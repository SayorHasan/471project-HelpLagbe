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
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + generateAccessToken(user)
          },
          body: JSON.stringify(body)
        });
        const data = await r.json().catch(() => ({}));
        assert.equal(r.status, expected, path + ' ' + JSON.stringify(data).slice(0, 110));
        return data;
      };
      assert.equal((await api(admin, "admin/providers/pending")).count, 1);
      await api(c, 'admin/providers/pending', undefined, 403, 'GET');
      // Exercise both roles, retries, OTP lockout and the approval boundary.
      const booking = await Booking.create({
        provider: p._id,
        customer: c._id,
        quotation: id(),
        request: id(),
        status: "confirmed",
        startTime: new Date('2035-01-01T04:00Z'),
        endTime: new Date('2035-01-01T05:00Z'),
        agreedPrice: 500,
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
      const end = await call(c, 'code', {
        stage: "completed"
      });
      // A provider can have multiple in-progress jobs with the same title.
      const other = await Booking.create({
        provider: p._id, customer: c._id, request: id(), quotation: id(),
        startTime: booking.startTime, endTime: booking.endTime, agreedPrice: 500, status: "in-progress"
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
