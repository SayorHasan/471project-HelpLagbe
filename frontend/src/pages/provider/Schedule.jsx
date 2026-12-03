
import { useEffect, useState } from "react";
import { CalendarDays, Clock, Plus, Trash2, Save } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import {
  getMyAvailability,
  updateMyAvailability,
} from "../../services/availabilityService";

const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const defaultWorkingDays = weekdays.map((_, index) => ({
  day: index,
  isWorking: index < 5,
  startTime: "09:00",
  endTime: "17:00",
}));

function Schedule() {
  const { token } = useAuth();

  const [workingDays, setWorkingDays] = useState(defaultWorkingDays);
  const [holidays, setHolidays] = useState([]);
  const [unavailablePeriods, setUnavailablePeriods] = useState([]);

  const [newHoliday, setNewHoliday] = useState("");
  const [newPeriod, setNewPeriod] = useState({
    title: "",
    startDate: "",
    endDate: "",
    reason: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const loadAvailability = async () => {
      try {
        const response = await getMyAvailability(token);

        setWorkingDays(response.availability.workingDays);
        setHolidays(response.availability.holidays);
        setUnavailablePeriods(response.availability.unavailablePeriods);
      } catch (err) {
        setError(
          err.response?.data?.message || "Failed to load your schedule."
        );
      } finally {
        setLoading(false);
      }
    };

    loadAvailability();
  }, [token]);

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

    if (
      new Date(newPeriod.startDate) >= new Date(newPeriod.endDate)
    ) {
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
            startDate: period.startDate,
            endDate: period.endDate,
            reason: period.reason,
          })),
        },
        token
      );

      setWorkingDays(response.availability.workingDays);
      setHolidays(response.availability.holidays);
      setUnavailablePeriods(response.availability.unavailablePeriods);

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

  return (
    <div className="schedule-page">
      <div className="schedule-header">
        <div>
          <span className="schedule-eyebrow">PROVIDER WORKSPACE</span>
          <h1>My Schedule</h1>
          <p>Manage your working hours, holidays, and unavailable periods.</p>
        </div>

        <button
          className="schedule-save-button"
          onClick={saveSchedule}
          disabled={saving}
        >
          <Save size={18} />
          {saving ? "Saving..." : "Save Schedule"}
        </button>
      </div>

      {error && <div className="schedule-alert error">{error}</div>}
      {success && <div className="schedule-alert success">{success}</div>}

      <section className="schedule-section">
        <div className="schedule-section-heading">
          <div className="schedule-icon">
            <Clock size={20} />
          </div>
          <div>
            <h2>Weekly Working Hours</h2>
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
                    onChange={(e) =>
                      updateWorkingDay(day.day, "startTime", e.target.value)
                    }
                  />
                  <span>to</span>
                  <input
                    type="time"
                    value={day.endTime}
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
            <h2>Holidays</h2>
            <p>Mark full days when you will not accept bookings.</p>
          </div>
        </div>

        <div className="schedule-add-row">
          <input
            type="date"
            value={newHoliday}
            onChange={(e) => setNewHoliday(e.target.value)}
          />
          <button className="schedule-add-button" onClick={addHoliday}>
            <Plus size={17} />
            Add Holiday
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
                  className="schedule-remove-button"
                  onClick={() => removeHoliday(date)}
                  aria-label="Remove holiday"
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
            <h2>Unavailable Periods</h2>
            <p>Block specific dates and times for appointments or personal work.</p>
          </div>
        </div>

        <div className="unavailable-form">
          <div className="schedule-form-field">
            <label>Title</label>
            <input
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
              <label>Start date and time</label>
              <input
                type="datetime-local"
                value={newPeriod.startDate}
                onChange={(e) =>
                  setNewPeriod({ ...newPeriod, startDate: e.target.value })
                }
              />
            </div>

            <div className="schedule-form-field">
              <label>End date and time</label>
              <input
                type="datetime-local"
                value={newPeriod.endDate}
                onChange={(e) =>
                  setNewPeriod({ ...newPeriod, endDate: e.target.value })
                }
              />
            </div>
          </div>

          <div className="schedule-form-field">
            <label>Reason (optional)</label>
            <input
              type="text"
              placeholder="Add a short reason"
              value={newPeriod.reason}
              onChange={(e) =>
                setNewPeriod({ ...newPeriod, reason: e.target.value })
              }
            />
          </div>

          <button
            className="schedule-add-button"
            onClick={addUnavailablePeriod}
          >
            <Plus size={17} />
            Add Unavailable Period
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
                    {new Date(period.startDate).toLocaleString("en-GB", {
                      timeZone: "Asia/Dhaka",
                    })}
                    {" — "}
                    {new Date(period.endDate).toLocaleString("en-GB", {
                      timeZone: "Asia/Dhaka",
                    })}
                  </p>
                  {period.reason && <small>{period.reason}</small>}
                </div>

                <button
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
                  aria-label="Remove unavailable period"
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
