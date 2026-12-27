import { ProviderTools, Calendar } from "./ProviderTools";
import { T } from "../../Language";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Clock, Plus, Trash2, Save, RefreshCw } from "lucide-react";
import {
  getMyAvailability,
  updateMyAvailability,
} from "../../services/availabilityService";
import {
  dateTimeLocalInZoneToISO,
  formatDateTimeLocalInZone,
} from "../../utils/timezone";
import "./schedule.css";

const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const defaultTimezone = "Asia/Dhaka";

const defaultWorkingDays = weekdays.map((_, index) => ({
  day: index,
  isWorking: index < 5,
  startTime: "09:00",
  endTime: "17:00",
}));

const formatUnavailableTime = (value, timezone) =>
  new Date(dateTimeLocalInZoneToISO(value, timezone)).toLocaleString("en-GB", {
    timeZone: timezone,
    dateStyle: "medium",
    timeStyle: "short",
  });

function Schedule() {
  const [workingDays, setWorkingDays] = useState(defaultWorkingDays);
  const [holidays, setHolidays] = useState([]);
  const [unavailablePeriods, setUnavailablePeriods] = useState([]);
  const [timezone, setTimezone] = useState(defaultTimezone);

  const [newHoliday, setNewHoliday] = useState("");
  const [newPeriod, setNewPeriod] = useState({
    title: "",
    startDate: "",
    endDate: "",
    reason: "",
  });

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchAvailability = useCallback(async () => {
    const response = await getMyAvailability();
    const availability = response?.availability;
    if (
      !availability ||
      !Array.isArray(availability.workingDays) ||
      availability.workingDays.length !== 7 ||
      !Array.isArray(availability.holidays) ||
      !Array.isArray(availability.unavailablePeriods)
    ) {
      throw new Error("The saved schedule data is incomplete.");
    }

    return availability;
  }, []);

  const applyAvailability = useCallback((availability) => {
    const loadedTimezone = availability.timezone || defaultTimezone;
    const loadedPeriods = availability.unavailablePeriods.map((period) => ({
      ...period,
      startDate: formatDateTimeLocalInZone(period.startDate, loadedTimezone),
      endDate: formatDateTimeLocalInZone(period.endDate, loadedTimezone),
    }));
    if (
      loadedPeriods.some((period) => !period.startDate || !period.endDate)
    ) {
      throw new Error("The saved unavailable periods contain invalid dates.");
    }

    setTimezone(loadedTimezone);
    setWorkingDays(availability.workingDays);
    setHolidays(availability.holidays);
    setUnavailablePeriods(loadedPeriods);
  }, []);

  const setLoadError = useCallback((err) => {
    setLoadFailed(true);
    setError(
      err.response?.data?.message ||
        err.message ||
        "Failed to load your schedule."
    );
  }, []);

  useEffect(() => {
    let active = true;
    fetchAvailability()
      .then((availability) => {
        if (!active) return;
        applyAvailability(availability);
        setLoadFailed(false);
        setError("");
      })
      .catch((err) => {
        if (active) setLoadError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyAvailability, fetchAvailability, setLoadError]);

  const loadAvailability = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    setError("");

    try {
      applyAvailability(await fetchAvailability());
    } catch (err) {
      setLoadError(err);
    } finally {
      setLoading(false);
    }
  }, [applyAvailability, fetchAvailability, setLoadError]);

  const updateWorkingDay = (dayNumber, field, value) => {
    setWorkingDays((previous) =>
      previous.map((day) =>
        day.day === dayNumber ? { ...day, [field]: value } : day
      )
    );
  };

  const addHoliday = () => {
    if (!newHoliday) return;

    if (holidays.includes(newHoliday)) {
      setError("This holiday has already been added.");
      return;
    }

    setHolidays((previous) => [...previous, newHoliday].sort());
    setNewHoliday("");
    setError("");
    setSuccess("");
  };

  const removeHoliday = (date) => {
    setHolidays((previous) => previous.filter((item) => item !== date));
    setSuccess("");
  };

  const addUnavailablePeriod = () => {
    if (
      !newPeriod.title.trim() ||
      !newPeriod.startDate ||
      !newPeriod.endDate
    ) {
      setError("Please provide a title, start date, and end date.");
      return;
    }

    let startDate;
    let endDate;
    try {
      startDate = dateTimeLocalInZoneToISO(newPeriod.startDate, timezone);
      endDate = dateTimeLocalInZoneToISO(newPeriod.endDate, timezone);
    } catch (dateError) {
      setError(dateError.message);
      return;
    }

    if (new Date(startDate) >= new Date(endDate)) {
      setError("End date and time must be after the start date and time.");
      return;
    }

    setUnavailablePeriods((previous) => [
      ...previous,
      { ...newPeriod },
    ]);

    setNewPeriod({
      title: "",
      startDate: "",
      endDate: "",
      reason: "",
    });

    setError("");
    setSuccess("");
  };

  const removeUnavailablePeriod = (id) => {
    setUnavailablePeriods((previous) =>
      previous.filter((period) => period._id !== id)
    );
    setSuccess("");
  };

  const saveSchedule = async () => {
    if (loadFailed) return;
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await updateMyAvailability(
        {
          workingDays,
          holidays,
          unavailablePeriods: unavailablePeriods.map((period) => ({
            title: period.title,
            startDate: dateTimeLocalInZoneToISO(period.startDate, timezone),
            endDate: dateTimeLocalInZoneToISO(period.endDate, timezone),
            reason: period.reason,
          })),
        }
      );

      setWorkingDays(response.availability.workingDays);
      setHolidays(response.availability.holidays);
      setUnavailablePeriods(
        response.availability.unavailablePeriods.map((period) => ({
          ...period,
          startDate: formatDateTimeLocalInZone(
            period.startDate,
            timezone
          ),
          endDate: formatDateTimeLocalInZone(period.endDate, timezone),
        }))
      );

      setLoadFailed(false);
      setSuccess("Your schedule has been saved successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to save your schedule."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="schedule-loading">Loading your schedule...</div>;
  }

  if (loadFailed) {
    return (
      <div className="schedule-page">
        <div className="schedule-header">
          <div>
            <span className="schedule-eyebrow">PROVIDER WORKSPACE</span>
            <h1><T>My Schedule</T></h1>
          </div>
        </div>
        <div className="schedule-alert error" role="alert">{error}</div>
        <button
          type="button"
          className="schedule-add-button"
          onClick={loadAvailability}
        >
          <RefreshCw size={17} />
          <T>Retry loading schedule</T>
        </button>
      </div>
    );
  }

  return (
    <div className="schedule-page">
      <div className="schedule-header">
        <div>
          <span className="schedule-eyebrow">PROVIDER WORKSPACE</span>
          <h1><T>My Schedule</T></h1>
          <p>
            Manage your working hours, holidays, and unavailable periods.
            Times use {timezone}.
          </p>
          <p>
            Customers can hire you only during these hours. Changes, including
            added holidays, apply only after you press Save Schedule.
          </p>
        </div>

        <button
          type="button"
          className="schedule-save-button"
          onClick={saveSchedule}
          disabled={saving || loadFailed}
        >
          <Save size={18} />
          <T>{saving ? "Saving..." : "Save Schedule"}</T>
        </button>
      </div>

      {error && <div className="schedule-alert error">{error}</div>}
      {success && <div className="schedule-alert success">{success}</div>}

      <ProviderTools edit />
      <Calendar days={workingDays} holidays={holidays} periods={unavailablePeriods} />
      <section className="schedule-section">
        <div className="schedule-section-heading">
          <div className="schedule-icon">
            <Clock size={20} />
          </div>
          <div>
            <h2><T>Weekly Working Hours</T></h2>
            <p>Choose the days and hours you are available for work.</p>
          </div>
        </div>

        <div className="working-days-list">
          {workingDays.map((day) => (
            <div className="working-day-row" key={day.day}>
              <label className="working-day-toggle">
                <input
                  type="checkbox"
                  checked={day.isWorking}
                  onChange={(e) =>
                    updateWorkingDay(day.day, "isWorking", e.target.checked)
                  }
                />
                <span>{weekdays[day.day]}</span>
              </label>

              {day.isWorking ? (
                <div className="working-hours-inputs">
                  <input
                    type="time"
                    value={day.startTime}
                    aria-label={`${weekdays[day.day]} start time`}
                    onChange={(e) =>
                      updateWorkingDay(day.day, "startTime", e.target.value)
                    }
                  />
                  <span>to</span>
                  <input
                    type="time"
                    value={day.endTime}
                    aria-label={`${weekdays[day.day]} end time`}
                    onChange={(e) =>
                      updateWorkingDay(day.day, "endTime", e.target.value)
                    }
                  />
                </div>
              ) : (
                <span className="day-unavailable">Day off</span>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="schedule-section">
        <div className="schedule-section-heading">
          <div className="schedule-icon">
            <CalendarDays size={20} />
          </div>
          <div>
            <h2><T>Holidays</T></h2>
            <p>Mark full days when you will not accept bookings.</p>
          </div>
        </div>

        <div className="schedule-add-row">
          <label htmlFor="schedule-holiday-date"><T>Holiday date</T></label>
          <input
            id="schedule-holiday-date"
            type="date"
            value={newHoliday}
            onChange={(e) => setNewHoliday(e.target.value)}
          />
          <button
            type="button"
            className="schedule-add-button"
            onClick={addHoliday}
          >
            <Plus size={17} />
            <T>Add Holiday</T>
          </button>
        </div>

        <div className="schedule-items-list">
          {holidays.length === 0 ? (
            <p className="schedule-empty">No holidays added yet.</p>
          ) : (
            holidays.map((date) => (
              <div className="schedule-item" key={date}>
                <span>{date}</span>
                <button
                  type="button"
                  className="schedule-remove-button"
                  onClick={() => removeHoliday(date)}
                  aria-label={`Remove holiday on ${date}`}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="schedule-section">
        <div className="schedule-section-heading">
          <div className="schedule-icon">
            <CalendarDays size={20} />
          </div>
          <div>
            <h2><T>Unavailable Periods</T></h2>
            <p>Block specific dates and times for appointments or personal work.</p>
          </div>
        </div>

        <div className="unavailable-form">
          <div className="schedule-form-field">
            <label htmlFor="unavailable-title"><T>Title</T></label>
            <input
              id="unavailable-title"
              type="text"
              placeholder="e.g. Personal appointment"
              value={newPeriod.title}
              onChange={(e) =>
                setNewPeriod({ ...newPeriod, title: e.target.value })
              }
            />
          </div>

          <div className="schedule-form-grid">
            <div className="schedule-form-field">
              <label htmlFor="unavailable-start"><T>Start date and time</T></label>
              <input
                id="unavailable-start"
                type="datetime-local"
                value={newPeriod.startDate}
                onChange={(e) =>
                  setNewPeriod({ ...newPeriod, startDate: e.target.value })
                }
              />
            </div>

            <div className="schedule-form-field">
              <label htmlFor="unavailable-end"><T>End date and time</T></label>
              <input
                id="unavailable-end"
                type="datetime-local"
                value={newPeriod.endDate}
                onChange={(e) =>
                  setNewPeriod({ ...newPeriod, endDate: e.target.value })
                }
              />
            </div>
          </div>

          <div className="schedule-form-field">
            <label htmlFor="unavailable-reason"><T>Reason (optional)</T></label>
            <input
              id="unavailable-reason"
              type="text"
              placeholder="Add a short reason"
              value={newPeriod.reason}
              onChange={(e) =>
                setNewPeriod({ ...newPeriod, reason: e.target.value })
              }
            />
          </div>

          <button
            type="button"
            className="schedule-add-button"
            onClick={addUnavailablePeriod}
          >
            <Plus size={17} />
            <T>Add Unavailable Period</T>
          </button>
        </div>

        <div className="schedule-items-list">
          {unavailablePeriods.length === 0 ? (
            <p className="schedule-empty">
              No unavailable periods added yet.
            </p>
          ) : (
            unavailablePeriods.map((period, index) => (
              <div
                className="schedule-item unavailable-item"
                key={period._id || `${period.startDate}-${index}`}
              >
                <div>
                  <strong>{period.title}</strong>
                  <p>
                    {formatUnavailableTime(period.startDate, timezone)}
                    {" — "}
                    {formatUnavailableTime(period.endDate, timezone)}
                  </p>
                  {period.reason && <small>{period.reason}</small>}
                </div>

                <button
                  type="button"
                  className="schedule-remove-button"
                  onClick={() => {
                    if (period._id) {
                      removeUnavailablePeriod(period._id);
                    } else {
                      setUnavailablePeriods((previous) =>
                        previous.filter((_, i) => i !== index)
                      );
                    }
                    setSuccess("");
                  }}
                  aria-label={`Remove unavailable period: ${period.title}`}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export default Schedule;
