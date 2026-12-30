import { useCallback, useEffect, useState } from 'react';
import { Clock3, Save, Sun, Snowflake } from 'lucide-react';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import './SchoolTimingPage.css';

const SEASONS = [
  { key: 'summer', label: 'Summer', icon: Sun },
  { key: 'winter', label: 'Winter', icon: Snowflake },
];

const WINGS = [
  { key: 'nursery_primary', label: 'Nursery to Class 5', detail: 'Early years and primary wing' },
  { key: 'higher', label: 'Classes 6–12', detail: 'Middle and senior wing' },
];

const EMPTY_TIMING = { start_time: '', end_time: '' };

function createEmptyTimings() {
  return Object.fromEntries(
    SEASONS.map(({ key: season }) => [
      season,
      Object.fromEntries(WINGS.map(({ key: wing }) => [wing, { ...EMPTY_TIMING }])),
    ]),
  );
}

function normalizeTime(time) {
  return typeof time === 'string' ? time.slice(0, 5) : '';
}

export default function SchoolTimingPage() {
  const { user } = useAuth();
  const isAdmin = (user?.role || '').toLowerCase() === 'admin';
  const { success, error: toastError } = useToast();
  const [season, setSeason] = useState('summer');
  const [timings, setTimings] = useState(createEmptyTimings);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [savingWing, setSavingWing] = useState('');

  const fetchTimings = useCallback(async () => {
    try {
      const { data } = await api.get('/school-timings');
      if (!data.success) throw new Error(data.message || 'Failed to load school timings.');

      const nextTimings = createEmptyTimings();
      for (const timing of data.data || []) {
        if (nextTimings[timing.season]?.[timing.wing]) {
          nextTimings[timing.season][timing.wing] = {
            start_time: normalizeTime(timing.start_time),
            end_time: normalizeTime(timing.end_time),
          };
        }
      }
      setTimings(nextTimings);
      setLoadError('');
    } catch (err) {
      const message = err.response?.data?.message || err.message || 'Failed to load school timings.';
      setLoadError(message);
      toastError(message);
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  useEffect(() => {
    fetchTimings();
  }, [fetchTimings]);

  function updateTiming(wing, field, value) {
    setTimings((previous) => ({
      ...previous,
      [season]: {
        ...previous[season],
        [wing]: { ...previous[season][wing], [field]: value },
      },
    }));
  }

  async function saveTiming(wing) {
    const timing = timings[season][wing];
    if (!timing.start_time || !timing.end_time) {
      toastError('Enter both the school start and dismissal times.');
      return;
    }
    if (timing.end_time <= timing.start_time) {
      toastError('Dismissal time must be later than school start time.');
      return;
    }

    setSavingWing(wing);
    try {
      const { data } = await api.put(`/school-timings/${season}/${wing}`, timing);
      if (!data.success) throw new Error(data.message || 'Failed to save school timing.');
      setTimings((previous) => ({
        ...previous,
        [season]: { ...previous[season], [wing]: {
          start_time: normalizeTime(data.data.start_time),
          end_time: normalizeTime(data.data.end_time),
        } },
      }));
      success(`${SEASONS.find((item) => item.key === season).label} timing saved.`);
    } catch (err) {
      toastError(err.response?.data?.message || err.message || 'Failed to save school timing.');
    } finally {
      setSavingWing('');
    }
  }

  const activeSeason = SEASONS.find((item) => item.key === season);

  return (
    <div className="school-timing-page">
      <section className="school-timing-intro">
        <div className="school-timing-intro-icon"><Clock3 size={22} /></div>
        <div>
          <h2>Seasonal school schedule</h2>
          <p>Set start and dismissal times independently for each school wing.</p>
        </div>
      </section>

      <div className="school-season-tabs" role="tablist" aria-label="School timing season">
        {SEASONS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={season === key}
            className={`school-season-tab ${season === key ? 'active' : ''}`}
            onClick={() => setSeason(key)}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {loadError ? (
        <div className="card school-timing-load-error" role="alert">
          <p>Could not load school timings: {loadError}</p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setLoading(true);
              setLoadError('');
              fetchTimings();
            }}
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="school-timing-grid">
          {WINGS.map(({ key, label, detail }) => {
            const timing = timings[season][key];
            const saving = savingWing === key;
            return (
              <section className="card school-timing-card" key={key}>
                <div className="school-timing-card-heading">
                  <div>
                    <span className="badge badge-sky">{activeSeason.label}</span>
                    <h3>{label}</h3>
                    <p>{detail}</p>
                  </div>
                  <div className="school-timing-card-icon"><Clock3 size={19} /></div>
                </div>

                {loading ? (
                  <div className="school-timing-loading" role="status">Loading schedule…</div>
                ) : (
                  <>
                    <div className="school-timing-fields">
                      <label className="form-group">
                        <span className="form-label">School starts</span>
                        <input
                          className="form-input"
                          type="time"
                          value={timing.start_time}
                          onChange={(event) => updateTiming(key, 'start_time', event.target.value)}
                          disabled={!isAdmin || saving || Boolean(savingWing)}
                        />
                      </label>
                      <label className="form-group">
                        <span className="form-label">School dismissal</span>
                        <input
                          className="form-input"
                          type="time"
                          value={timing.end_time}
                          onChange={(event) => updateTiming(key, 'end_time', event.target.value)}
                          disabled={!isAdmin || saving || Boolean(savingWing)}
                        />
                      </label>
                    </div>
                    {isAdmin && (
                      <div className="school-timing-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => saveTiming(key)}
                          disabled={Boolean(savingWing)}
                        >
                          <Save size={14} />
                          {saving ? 'Saving…' : 'Save schedule'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
