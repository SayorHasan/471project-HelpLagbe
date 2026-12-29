const {
  MongoMemoryReplSet
} = require('mongodb-memory-server-core');
(async () => {
  const db = await MongoMemoryReplSet.create({
    replSet: {
      count: 1
    },
    binary: {
      version: '8.0.12'
    }
  });
  try {
    // Run only with an isolated replica set and fake gateway credentials.
    process.env.NODE_ENV = "test";
    delete process.env.MAILTRAP_API_TOKEN;
    process.env.SSLCOMMERZ_LIVE = 'false';
    const m = require('mongoose'),
      assert = require('node:assert/strict');
    process.env.JWT_SECRET = require('crypto').randomUUID();
    delete process.env.REDIS_URL;
    const rt = await import('../src/realtime.js');
    const server = require('http').createServer((await import('../src/app.js')).default);
    await rt.initializeRealtime(server);
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    await m.connect(db.getUri());
    try {
      const Booking = m.model("Booking"),
        Availability = m.model("Availability");
      const id = () => new m.Types.ObjectId();
      const c = {
          _id: id(),
          role: "customer"
        },
        p = {
          _id: id(),
          role: "provider",
          providerVerification: "approved"
        };
      const admin = {
          role: 'admin',
          _id: id()
        },
        applicant = {
          role: 'provider',
          _id: id(),
          providerVerification: "pending"
        };
      const User = m.model('User');
      for (const u of [c, p, admin, applicant]) await User.collection.insertOne({
        ...u,
        isActive: true,
        email: String(u._id),
        name: u.role,
        phone: "01712345678",
        tokenVersion: 0
      });
      const {
        generateAccessToken
      } = await import('../src/utils/accessToken.js');
      const api = async (user, path, body, expected = 200, method = body ? 'POST' : 'GET') => {
        const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
          method,
          headers: {
            ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
            Authorization: 'Bearer ' + generateAccessToken(user)
          },
          body: body instanceof FormData ? body : JSON.stringify(body)
        });
        const data = await r.json().catch(() => ({}));
        assert.equal(r.status, expected, path + ' ' + JSON.stringify(data).slice(0, 110));
        return data;
      };
      assert.equal((await api(admin, "admin/providers/pending")).count, 1);
      await api(c, 'admin/providers/pending', undefined, 403, 'GET');
      const pin = { area: "Badda", address: "Middle Badda", coordinates: { lat: 23.78, lng: 90.42 } };
      const home = "customer-tools/addresses/home";
      const favourite = "customer-tools/providers/" + p._id;
      await api(p, "customer-tools", undefined, 403);
      await api(c, home, { ...pin, coordinates: { lat: 91, lng: 0 } }, 400, "PUT");
      await api(c, home, pin, 204, "PUT");
      await api(c, favourite, {}, 204, "PUT");
      await api(c, favourite, {}, 204, "PUT");
      const prefs = await api(c, "customer-tools");
      assert.deepEqual(prefs.addresses.home.coordinates, pin.coordinates);
      assert.equal(prefs.providers.length, 1);
      await api(c, favourite, undefined, 204, "DELETE");
      await api(c, home, undefined, 204, "DELETE");
      assert.deepEqual(await api(c, "customer-tools"), { providers: [], addresses: {} });
      const prices = "customer-tools/prices?category=Cleaning&area=Badda";
      const samples = [500, 700, 800].map(agreedPrice => ({
        _id: id(), provider: p._id, customer: c._id, request: id(), quotation: id(),
        status: "completed", jobCategory: "Cleaning", serviceArea: "Badda", agreedPrice,
      }));
      await Booking.collection.insertMany(samples.slice(0, 2));
      assert.equal((await api(c, prices)).range, null);
      await Booking.collection.insertOne(samples[2]);
      assert.deepEqual((await api(c, prices)).range, { _id: null, low: 500, high: 800, count: 3 });
      assert.equal((await api(c,prices)).estimate.amount,700);
      await Booking.deleteMany({ _id: { $in: samples.map(s => s._id) } });
      // Exercise both roles, retries, OTP lockout and the approval boundary.
      const booking = await Booking.create({
        provider: p._id,
        customer: c._id,
        quotation: id(),
        request: id(),
        status: "confirmed",
        startTime: new Date('2035-01-01T04:00Z'),
        endTime: new Date('2035-01-01T05:00Z'),
        agreedPrice: 500, warrantyDays: 7,
        statusHistory: [{
          status: "booked",
          changedAt: new Date(),
          changedBy: c._id
        }]
      });
      await Availability.create({
        provider: p._id,
        workingDays: Array.from({
          length: 7
        }, (_, day) => ({
          day,
          isWorking: true,
          startTime: "09:00",
          endTime: "17:00"
        }))
      });
      const limits = { online: true, dailyLimit: 1, bufferMinutes: 30, radiusKm: 5 };
      await api(c, "availability/tools", undefined, 403);
      await api(p, "availability/tools", limits, 400, "PUT");
      await User.updateOne({ _id: p._id }, { $set: {
        serviceLocation: pin.coordinates, serviceAreas: ["Badda"], serviceCategories: ["Cleaning"],
      } });
      await api(p, "availability/tools", limits, 200, "PUT");
      assert.deepEqual((await api(p, "availability/tools")).settings, limits);
      const template = { label: "Standard", proposal: "Clean room", price: 500, estimatedDurationMinutes: 60, warrantyDays: 2 };
      const saved = await api(p, "availability/templates", template);
      assert.equal(saved.templates[0].price, 500);
      await api(p, "availability/templates/" + saved.templates[0]._id, undefined, 204, "DELETE");
      assert.equal((await api(p, "availability/templates")).templates.length, 0);
      const requests = m.model("ServiceRequest").collection;
      const example = { _id: id(), customer: c._id, category: "Cleaning", area: "Badda", status: "active",
        coordinates: pin.coordinates, preferredStart: new Date("2035-01-01T07:00:00Z"), estimatedDurationMinutes: 60 };
      await m.model("ServiceRequest").create({ ...example, title: "Cleaning", description: "Clean room", address: "Badda" });
      const suggested = async () => (await api(c, "customer-tools/matches/" + example._id)).providers;
      assert.equal((await suggested()).length, 0);
      await requests.updateOne({ _id: example._id }, { $set: { preferredStart: new Date("2035-01-04T07:00:00Z") } });
      assert.equal((await suggested())[0]._id, String(p._id));
      await api(p, "availability/tools", { ...limits, online: false }, 200, "PUT");
      assert.equal((await suggested()).length, 0);
      assert.equal((await api(admin, "customer-tools/outcomes")).rows[0].shown, 1);
      await api(c, "customer-tools/outcomes", undefined, 403);
      await api(p, "quotations/" + example._id, template, 409);
      await api(p, "availability/tools", limits, 200, "PUT");
      const { quotation } = await api(p, "quotations/" + example._id, template, 201);
      const offers = await api(c, "quotations/request/" + example._id);
      assert.equal(offers.quotations[0].availability.available, true);
      const hire = await api(c, "bookings/accept/" + quotation._id, { requestId: example._id }, 201);
      assert.equal(hire.booking.warrantyDays, 2);
      assert.equal((await api(admin, "customer-tools/outcomes")).rows[0].booked, 1);
      await api(p, "availability/tools", { ...limits, radiusKm: 0, dailyLimit: 0, bufferMinutes: 0 }, 200, "PUT");
      async function call(user, path, body, expected = 200) {
        return api(user, 'bookings/' + booking.id + '/' + (path === 'early' ? 'early-start-decision' : path), body, expected, path === 'status' ? 'PATCH' : 'POST');
      }
      await call(c, 'reschedule', {
        action: 'propose',
        startTime: '2035-01-02T00:00:00Z'
      }, 409);
      const res = await call(c, 'reschedule', {
        action: 'propose',
        startTime: '2035-01-02T04:00:00Z'
      });
      const accept = {
        action: 'accept',
        proposalId: res.booking.reschedule._id
      };
      await call(c, 'reschedule', accept, 403);
      const changed = await call(p, 'reschedule', accept);
      assert.equal(changed.booking.startTime, '2035-01-02T04:00:00.000Z');
      await call(p, 'reschedule', accept, 409);
      const { sendUpcomingReminders } = await import('../src/services/bookingJourney.js');
      const now = new Date("2035-01-02T03:30:00Z");
      await sendUpcomingReminders(now);
      await sendUpcomingReminders(now);
      assert.equal(await Booking.db.model("Notification").countDocuments({
        title: "Booking starts within an hour", targetPath: new RegExp(booking.id + "$")
      }), 2);
      await call(p, 'visit', {action:'arrive'}, 409);
      await call(p, 'visit', {action:'travel'});
      await call(p, 'visit', {action:'arrive'});
      const stage = "in-progress";
      await call(c, 'code', {
        stage
      }, 409);
      await Booking.updateOne({
        _id: booking.id
      }, {
        $set: {
          earlyStartRequest: {
            status: 'pending',
            requestedAt: new Date()
          }
        }
      });
      await call(c, 'early', {
        decision: 'approve'
      });
      assert.equal((await Booking.findById(booking.id)).status, "confirmed");
      await call(p, "status", { status: stage }, 400);
      assert.equal((await Booking.findById(booking.id)).status, "confirmed");
      for (let i = 0; i < 2; i++) await api(p, 'bookings/' + booking.id + '/verification-request', {
        stage
      }, 204);
      assert.equal(await m.model("Notification").countDocuments({
        type: "booking-verification"
      }), 1);
      await call(p, 'code', {
        stage
      }, 403);
      let {
        code
      } = await call(c, 'code', {
        stage
      });
      assert.match(code, /^\d{6}$/);
      for (let i = 0; i < 5; i++) await call(p, 'status', {
        status: stage,
        otp: 'xxxx'
      }, 400);
      await call(p, 'status', {
        status: stage,
        otp: code
      }, 400);
      await m.model('JobCode').updateOne({
        _id: booking.id
      }, {
        $set: {
          issuedAt: new Date(0)
        }
      });
      code = (await call(c, 'code', {
        stage
      })).code;
      await call(p, 'status', {
        status: stage,
        otp: code
      });
      await call(p, 'status', {
        status: "completed",
        otp: code
      }, 400);
      await call(p, "status", { status: "completed" }, 400);
      assert.equal((await Booking.findById(booking.id)).status, "in-progress");
      await call(c, 'code', {stage:"completed"}, 409);
      const submission = {action:"submit", notes:"Work complete"};
      await call(p, 'visit', submission, 409);
      const photo = new FormData();
      const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=", "base64");
      photo.append("afterImages", new Blob([pixel], {type:"image/png"}), "test.png");
      const uploaded = await call(p, "evidence", photo);
      const file = uploaded.booking.afterImages[0];
      assert.match(file, /^[/]uploads[/]evidence[/][a-f0-9-]+[.]png$/);
      try {
        await call(p, 'visit', submission);
        await call(p, 'visit', submission, 409);
        await call(p, "evidence", photo, 400);
        const review = (await api(c, "bookings/" + booking.id)).booking;
        assert.equal(review.completionNotes, submission.notes);
        assert.deepEqual(review.afterImages, [file]);
      } finally {
        await require("node:fs/promises").unlink("." + file);
      }
      const end = await call(c, 'code', {
        stage: "completed"
      });
      // A provider can have multiple in-progress jobs with the same title.
      const other = await Booking.create({
        provider: p._id, customer: c._id, request: id(), quotation: id(),
        startTime: booking.startTime, endTime: booking.endTime, agreedPrice: 500, workSubmittedAt: new Date(), status: "in-progress"
      });
      const list = (await api(p, "bookings/provider")).bookings;
      assert.equal(list.find(row => row._id === booking.id).codeExpiresAt, end.expiresAt);
      assert.equal(list.find(row => row._id === other.id).codeExpiresAt, null);
      const wrongJob = await api(p, "bookings/" + other.id + "/status",
        { status: "completed", otp: end.code }, 400, "PATCH");
      assert.ok(wrongJob.message.includes(other.id.slice(-8).toUpperCase()));
      assert.equal((await Booking.findById(other.id)).status, "in-progress");
      await call(p, 'status', {
        status: "completed",
        otp: end.code
      });
      const completed = await Booking.findById(booking.id);
      assert.equal(completed.warrantyUntil - completed.statusHistory.at(-1).changedAt, 7 * 86400000);
      assert.equal((await Booking.findById(booking.id)).status, "completed");
      await api(c, 'payments/bookings/' + booking.id + '/cash', {});
      await api(p, 'payments/bookings/' + booking.id + '/cash/confirm', {
        received: true
      });
      assert.equal((await api(p, 'bookings/provider')).bookings.find(job => job._id === booking.id).paymentStatus, 'paid');
      const cancel = await Booking.create({
        provider: p._id,
        customer: c._id,
        request: id(),
        quotation: id(),
        startTime: new Date(Date.now() - 60000),
        endTime: new Date(Date.now() + 3600000),
        agreedPrice: 500,
        statusHistory: [{
          status: "booked",
          changedAt: new Date(),
          changedBy: c._id
        }]
      });
      // A scheduled job must require a code even after its start time has passed.
      await api(p, "bookings/" + cancel.id + "/status", { status: "in-progress" }, 400, "PATCH");
      assert.equal((await Booking.findById(cancel.id)).status, "confirmed");
      await api(c, 'bookings/' + cancel.id + '/status', {
        status: 'cancelled',
        cancellationReason: "Schedule conflict"
      }, 200, 'PATCH');
      // Never contact an external payment or SMS service.
      Object.assign(process.env, {
        TWILIO_ACCOUNT_SID: 'demo',
        TWILIO_AUTH_TOKEN: 'demo',
        TWILIO_VERIFY_SERVICE_SID: 'demo',
        SSLCOMMERZ_PUBLIC_URL: 'https://example.invalid',
        SSLCOMMERZ_STORE_ID: 'demo',
        SSLCOMMERZ_STORE_PASSWORD: 'demo',
        FRONTEND_URL: 'http://localhost:5173'
      });
      const realFetch = global.fetch;
      let transaction,
        wrong = true;
      global.fetch = async (url, options) => {
        const u = new URL(url);
        if (u.hostname === "127.0.0.1") return realFetch(url, options);
        if (u.hostname === "verify.twilio.com") return Response.json({
          sid: "test",
          to: "+8801712345678",
          status: options.body.get('Code') === '123456' ? 'approved' : 'pending'
        });
        if (u.hostname !== "sandbox.sslcommerz.com") throw Error("Unexpected request");
        if (u.pathname.includes("gwprocess")) {
          transaction = options.body.get("tran_id");
          return Response.json({
            status: "SUCCESS",
            sessionkey: 'local-key',
            GatewayPageURL: "https://sandbox.sslcommerz.com/demo"
          });
        }
        const row = {
          status: "VALID",
          currency: "BDT",
          tran_id: transaction,
          amount: wrong ? 501 : 500,
          val_id: 'test',
          card_type: 'BKASH',
          risk_level: '0'
        };
        return Response.json(u.pathname.includes("merchantTrans") ? {
          ...row,
          sessionkey: 'local-key'
        } : row);
      };
      for (const user of [p, c]) {
        await api(user, "phone", {
          action: "send"
        });
        await api(user, "phone", {
          code: "123457"
        }, 400);
        await api(user, "phone", {
          code: "123456"
        });
        assert((await api(user, "phone")).verified);
      }
      await api(c, 'finance/' + booking.id, {
        action: 'refund',
        reason: 'Work incomplete'
      });
      await api(p, 'finance/' + booking.id, {
        action: 'approve-refund'
      }, 403);
      await api(admin, 'finance/' + booking.id, {
        action: 'approve-refund'
      });
      await api(admin, 'finance/' + booking.id, {
        action: 'record-refund',
        reference: 'REF-1'
      });
      const digital = await Booking.create({
        provider: p._id,
        customer: c._id,
        request: id(),
        quotation: id(),
        status: 'completed',
        startTime: booking.startTime,
        endTime: booking.endTime,
        agreedPrice: 500
      });
      const prefix = 'payments/bookings/' + digital.id;
      assert.equal((await api(c, "payments/local")).available, true);
      await api(c, prefix + '/local', {});
      assert.equal((await api(c, prefix + '/local', {})).checkoutUrl, 'https://sandbox.sslcommerz.com/demo');
      await api(c, prefix + '/cash', {}, 409);
      await api(c, prefix + '/refresh', {}, 502);
      wrong = false;
      await api(c, prefix + '/refresh', {});
      assert.equal((await Booking.findById(digital.id)).paymentStatus, "paid");
      await api(p, "finance/" + digital.id, {
        action: 'withdraw'
      });
      const queue = await api(admin, 'finance');
      assert.equal(queue.entries.length, 2);
      assert.equal(queue.entries.find(e => e._id === digital.id).payout.status, 'requested');
      await api(admin, "finance/" + digital.id, {
        action: 'record-payout',
        commission: 25,
        reference: 'PAY01'
      });
      assert.equal((await api(p, 'bookings/provider')).bookings.find(e => e._id === digital.id).payout.amount, 475);
      await api(admin, 'admin/providers/' + applicant._id + '/verification', {
        status: 'approved'
      }, 400, 'PATCH');
      await User.updateOne({
        _id: applicant._id
      }, {
        $set: {
          verificationDocument: {
            storedName: 'sample.pdf',
            originalName: 'sample.pdf',
            mimeType: 'application/pdf',
            size: 1000
          }
        }
      });
      await api(admin, 'admin/providers/' + applicant._id + '/verification', {
        status: 'approved',
        checks: {
          identity: true,
          certificate: true
        }
      }, 200, 'PATCH');
      await api(c, "operations/dashboard", undefined, 403);
      const report = await api(admin, "operations/dashboard?days=30");
      assert.equal(report.money.commission, 25);
      const ledger = await api(admin, "operations/payments?q=" + digital.id);
      assert.equal(ledger.rows[0].paid, 500);
      const compare = "operations/payments/" + digital.id + "/check";
      assert.equal(ledger.rows[0].reference,(await Booking.findById(digital.id)).localTransaction);
      const line = { amount:500, reference:ledger.rows[0].reference };
      await api(c,compare,line,403);
      assert.equal((await api(admin,compare,{...line,amount:400})).reason,"Statement discrepancy");
      assert.equal((await api(admin,compare,line)).reason,"Statement matched");
      assert.equal((await api(admin,"operations/payments?q="+digital.id)).rows[0].statement,"Statement matched");
      await api(admin, "operations/dashboard?days=5000", undefined, 400);
      const config = await api(admin, "operations/controls", {
        kind:"categories", value:"Bike repair", version:report.config.version,
      },200,"PATCH");
      assert.ok((await api(c,"operations/catalogue")).categories.includes("Bike repair"));
      await api(admin, "operations/controls", {
        kind:"categories", value:"Bike repair", archive:true, version:config.version,
      },200,"PATCH");
      assert.ok(!(await api(c,"operations/catalogue")).categories.includes("Bike repair"));
      const secret = "local-appeal-test";
      const bcrypt = require("bcryptjs");
      const email = "appeal@example.test";
      await User.updateOne({_id:applicant._id},{$set:{isActive:false,email,password:await bcrypt.hash(secret,4)}});
      const appeal = { email, password:secret, message:"Please review my suspension." };
      await api(applicant,"operations/appeal",appeal);
      await api(applicant,"operations/appeal",appeal,409);
      const appeals = (await api(admin,"operations/dashboard")).appeals;
      assert.equal(appeals[0].appeal.message,appeal.message);
      await api(admin,"operations/appeals/"+applicant._id,{approve:true,reason:"Identity rechecked by reviewer."},200,"PATCH");
      assert.equal((await User.findById(applicant._id)).isActive,true);
      assert.equal((await api(c,"health/ready")).status,"ready");
      const reference = "pi_fixture_" + digital.id;
      await Booking.updateOne({_id:digital._id},{$set:{stripePaymentIntentId:reference}});
      await assert.rejects(Booking.updateOne({_id:booking._id},{$set:{stripePaymentIntentId:reference}}), {code:11000});
      // Exercise permissions through the API with real tokens for every staff level.
      const staff = {};
      for (const adminLevel of ["support","operations","finance"]) {
        const account = { _id:id(), role:"admin", adminLevel, name:"Staff "+adminLevel, isActive:true,
          tokenVersion:0, email:adminLevel+"@example.test" };
        await User.collection.insertOne(account);
        staff[adminLevel] = account;
      }
      const desk = "admin/desk/";
      const { support, operations, finance } = staff;
      await api(c,desk+"attention",undefined,403);
      await api(support,"admin/providers/pending",undefined,403);
      await api(support,"finance",undefined,403);
      await api(support,"admin/audit-logs",undefined,403);
      await api(support,"admin/users/"+p._id+"/role",{role:"admin",reason:"Not permitted"},403,"PATCH");
      await api(operations,"admin/providers/pending");
      await api(operations,"operations/payments",undefined,403);
      await api(finance,"admin/users",undefined,403);
      await api(finance,"complaints",undefined,403);
      await api(finance,desk+"users/"+c._id,undefined,403);
      await api(finance,desk+"attention?kind=verification",undefined,403);
      assert.equal((await api(support,"operations/dashboard")).money,null);
      const userPanel = await api(support,desk+"users/"+c._id);
      assert.ok(userPanel.jobs.length);
      assert.equal(userPanel.user.password,undefined);
      assert.equal(userPanel.totals.completed > 0,true);
      const history = await api(support,desk+"bookings/"+booking.id);
      assert.ok(history.timeline.some(e=>e.title==="Work submitted"));
      assert.ok(history.timeline.some(e=>e.title==="Reschedule · accepted"));
      assert.equal(history.job.payout,undefined);
      const payment = await api(finance,desk+"bookings/"+digital.id);
      assert.equal(payment.job.payout.commission,25);
      assert.equal(payment.job.beforeImages,undefined);
      assert.equal((await api(finance,desk+"search?q="+reference)).jobs[0]._id,digital.id);
      assert.equal((await api(support,desk+"search?q="+reference)).jobs.length,0);
      assert.equal((await api(admin,desk+"search?q="+booking.id)).jobs[0]._id,booking.id);
      assert.equal((await api(operations,desk+"search?q=01712345678")).users.length>0,true);
      const waiting = await m.model("ServiceRequest").create({
        customer:c._id, category:"Cleaning", title:"Waiting job", description:"Clean room",
        address:"Badda", area:"Badda",preferredStart:new Date(Date.now()+86400000),
        createdAt:new Date(Date.now()-3*3600000),
      });
      for (const denied of [c,p,support,finance]) await api(denied,desk+"live",undefined,403);
      await api(admin,desk+"live?kind=unknown",undefined,400);
      const demand = await api(operations,desk+"live?kind=requests");
      assert(demand.rows.some(row=>row._id===waiting.id && !row.address));
      assert(demand.byArea.some(area=>area._id==="Badda"));
      const { io:openSocket } = require("socket.io-client");
      const { getClientOrigin } = await import("../src/utils/clientOrigin.js");
      const sessions = [];
      const connect = async user => {
        const client = openSocket("http://127.0.0.1:"+server.address().port,{
          auth:{token:generateAccessToken(user)},extraHeaders:{Origin:getClientOrigin()},
          transports:["websocket"],reconnection:false,forceNew:true,
        });
        sessions.push(client);
        await new Promise((resolve,reject)=>{
          client.once("connect",resolve);
          client.once("connect_error",reject);
        });
        return client;
      };
      try {
        const monitor = await connect(operations);
        const changed = new Promise(resolve=>monitor.once("operations:changed",()=>resolve(true)));
        await connect(p);
        await connect(p);
        const pendingProvider = { _id:id(),role:"provider",providerVerification:"pending",isActive:true,
          name:"Pending",email:"pending@example.test",tokenVersion:0 };
        await User.collection.insertOne(pendingProvider);
        await connect(pendingProvider);
        const live = await api(admin,desk+"live?kind=providers");
        assert.equal(live.counts.providers,1);
        assert.equal(live.rows[0]._id,String(p._id));
        assert.equal(live.rows[0].email,undefined);
        assert(await Promise.race([changed,new Promise(resolve=>setTimeout(resolve,4000).unref())]));
        const testJob = id();
        await Booking.collection.insertOne({_id:testJob,status:"confirmed",startTime:new Date(Date.now()-60000),provider:p._id});
        assert((await api(admin,desk+"live?kind=late")).rows.some(row=>row._id===String(testJob)));
        await Booking.updateOne({_id:testJob},{$set:{status:"in-progress"}});
        assert((await api(operations,desk+"live")).rows.some(row=>row._id===String(testJob)));
        await Booking.deleteOne({_id:testJob});
      } finally { sessions.forEach(client=>client.close()); }
      const attention = await api(operations,desk+"attention");
      assert.equal(attention.counts.unmatched,1);
      assert.equal(attention.counts.refunds,undefined);
      assert.equal((await api(operations,desk+"attention?kind=unmatched")).rows[0]._id,waiting.id);
      assert.equal((await api(operations,desk+"attention?kind=unmatched&hours=4")).rows.length,0);
      await m.model("Quotation").collection.insertOne({request:waiting._id,provider:p._id,price:500});
      assert.equal((await api(operations,desk+"attention")).counts.unmatched,0);
      await api(support,desk+"reports",undefined,403);
      assert.equal((await api(operations,desk+"reports?days=7")).rows[0].gross,undefined);
      const reportRows = (await api(finance,desk+"reports?days=7")).rows;
      assert.equal(reportRows.length,7);
      assert.equal(reportRows.at(-1).commission,25);
      const assign = {level:"operations",reason:"Cover verification queue"};
      await api(support,desk+"users/"+finance._id+"/access",assign,403,"PATCH");
      await api(admin,desk+"users/"+admin._id+"/access",assign,400,"PATCH");
      await api(admin,desk+"users/"+support._id+"/access",assign,204,"PATCH");
      await api(support,"admin/providers/pending",undefined,401);
      support.tokenVersion++;
      await api(support,"admin/providers/pending");
      const pack = {tier:"Basic",category:"Cleaning",price:900,scope:"Two rooms",minutes:60};
      const listing = {serviceCategories:["Cleaning"],serviceAreas:["Badda"],serviceCharges:[{category:"Cleaning",unit:"per job",amount:1234}],servicePackages:[pack]};
      await api(p,"profile/me",{...listing,servicePackages:[pack,pack]},400,"PUT");
      assert.equal((await api(p,"profile/me",listing,200,"PUT")).profile.servicePackages[0].price,900);
      const fallback = await api(c,prices);
      assert.deepEqual(fallback.estimate,{amount:1234,count:1,source:"rates"});
      const series = {...pin,description:"Clean two rooms",category:"Cleaning",preferredStart:"2036-05-01T06:00:00Z",
        estimatedDurationMinutes:60,budget:900,targetProvider:String(p._id),packageTier:"Basic",
        packageScope:"Two rooms",repeat:{days:7,count:3}};
      await api(c,"service-requests",{...series,budget:1},409);
      await api(c,"service-requests",{...series,urgent:true},400);
      const batch = await api(c,"service-requests",series,201);
      const visits = await m.model("ServiceRequest").find({seriesId:batch.seriesId}).sort({visitNumber:1});
      assert.equal(visits.length,3);
      assert.equal(visits[2].preferredStart-visits[0].preferredStart,14*86400000);
      assert.equal(visits[2].requestedPackage.price,900);
      const visible = await api(p,"marketplace/requests");
      assert(visible.serviceRequests.some(r=>r.seriesId===batch.seriesId && r.requestedPackage.tier==="Basic"));
      await api(c,"service-requests",{...series,repeat:{count:9,days:7}},400);
      const dispute = (await api(c,"complaints",{bookingId:booking.id,category:"service",
        subject:"Disputed completion",description:"Please check the completion photos."},201)).complaint;
      const statementPath = "complaints/"+dispute._id+"/statements";
      await api(await User.findById(applicant._id),statementPath,{text:"Not my case"},404);
      await api(p,statementPath,{text:"The work photos are in the booking."},201);
      assert.equal((await api(c,statementPath,{text:"I reviewed the photos."},201)).statements.length,2);
      assert((await api(operations,"complaints?disputes=true")).complaints.some(x=>x._id===dispute._id));
      await api(finance,"complaints?disputes=true",undefined,403);
      await m.model("Complaint").updateOne({_id:dispute._id},{$set:{status:"resolved"}});
      await api(c,statementPath,{text:"Closed"},404);
      // Provider consent, transactional discounts and reserved revisit hours.
      await api(finance,"business/controls",undefined,403);
      await api(c,"business/executive",undefined,403);
      await api(admin,"business/coupons",{code:"DEMO10",limit:2,percent:10,expires:"2039-01-01"},201);
      await api(p,"availability/tools",{online:true,dailyLimit:0,bufferMinutes:0,radiusKm:0},200,"PUT");
      const instant = {...series,description:pack.scope,repeat:undefined,preferredStart:"2037-06-10T06:00:00Z",
        instant:true,coupon:"DEMO10",expectedPrice:810,expectedWarranty:14};
      await api(c,"service-requests",instant,409);
      await api(p,"profile/me",{...listing,servicePackages:[{...pack,instant:true,warrantyDays:14,discountCap:10}]},200,"PUT");
      await api(c,"service-requests",{...instant,expectedPrice:1},409);
      const fixed = (await api(c,"service-requests",instant,201)).booking;
      assert.equal(fixed.agreedPrice,810);
      assert.equal(fixed.pricing.discount,90);
      await api(c,"service-requests",instant,409);
      assert.equal((await api(admin,"business/controls")).coupons[0].used,1);
      assert.equal((await api(c,"business/search?q="+fixed._id)).rows[0].id,fixed._id);
      await api(p,"business/expenses",{date:"2025-02-01",amount:123,category:"Transport"},201);
      const expense=(await api(p,"business/records")).expenses[0];
      await api(c,"business/expenses/"+expense._id,undefined,403,"DELETE");
      await api(p,"business/expenses/"+expense._id,undefined,200,"DELETE");
      await Booking.updateOne({_id:fixed._id},{$set:{status:"completed",warrantyUntil:new Date("2037-06-24")}});
      const revisit="business/revisit/"+fixed._id;
      await api(c,revisit,{action:"request",issue:"Missed a room",start:"2037-06-11T10:00"});
      await api(p,revisit,{action:"approve"});
      await api(c,"service-requests",{...instant,preferredStart:"2037-06-11T04:00:00Z"},409);
      assert.equal((await api(c,"business/records")).jobs.find(j=>j._id===fixed._id).revisit.status,"scheduled");
      await api(admin,"business/executive");
      for (const value of [true,false]) {
        const {config}=await api(admin,"business/controls");
        await api(admin,"business/controls",{key:"maintenance",value,version:config.version},200,"PATCH");
        if (value) await api(c,"service-requests",instant,503);
      }
      // Round-trip actual BSON documents and indexes to a separate disposable database.
      const source = m.connection.db;
      const restored = m.connection.getClient().db("restore_check");
      const { BSON } = m.mongo;
      for (const { name } of await source.listCollections().toArray()) {
        if (name.startsWith("system.")) continue;
        const original = source.collection(name);
        const docs = await original.find().sort({_id:1}).toArray();
        const backup = BSON.serialize({ docs, indexes:await original.indexes() });
        const copy = BSON.deserialize(backup);
        const target = await restored.createCollection(name);
        for (const index of copy.indexes) {
          if (index.name === "_id_") continue;
          const { key, v, ...options } = index;
          await target.createIndex(key,options);
        }
        if (copy.docs.length) await target.insertMany(copy.docs);
        assert.deepEqual(await target.find().sort({_id:1}).toArray(),docs);
        assert.equal((await target.indexes()).length,copy.indexes.length);
      }
      console.log("Launch workflow checks passed.");
    } finally {
      await rt.closeRealtime();
      await m.disconnect();
    }
  } finally {
    await db.stop();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
