import { useState, useEffect } from 'react';
import { useFlow } from '../state';
import { makeRecord, ofKind } from '../domain/model';
import { habitDue, habitDone, taskDue, taskDone } from '../domain/logic';
import { weekStart } from '../domain/dates';
export function DevicePreview() {
  const { records, date, save, online } = useFlow();
  const [screen, setScreen] = useState('Accueil'),
    [clock, setClock] = useState('');
  useEffect(() => {
    const tick = () =>
      setClock(
        new Intl.DateTimeFormat('fr-FR', {
          timeZone: 'Europe/Ljubljana',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date()),
      );
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  const habits = ofKind(records, 'habit').filter((h) => habitDue(h, date)),
    tasks = ofKind(records, 'task').filter((t) => taskDue(t, date) && !taskDone(t, date)),
    meals = ofKind(records, 'meal').filter(
      (m) => m.data.week === weekStart(date) && m.data.status === 'planned',
    );
  return (
    <div className="device-page">
      <p>
        Aperçu interactif web · 480 × 272 · utilise les données de ce navigateur.
        <br />
        Ce n’est pas une simulation du firmware ou du réseau STM32.
      </p>
      <div className="device-frame">
        <header>
          <strong>maribor flow</strong>
          <span>
            {online ? '● En ligne' : '○ Hors ligne'} · {clock}
          </span>
        </header>
        <main>
          {screen === 'Accueil' ? (
            <>
              <h2>Une chose à la fois.</h2>
              <div className="device-tiles">
                <button onClick={() => setScreen('Routines')}>
                  {habits.filter((h) => habitDone(records, h.id, date)).length}/{habits.length}
                  <small>Routines</small>
                </button>
                <button onClick={() => setScreen('Repas')}>
                  {meals.length}
                  <small>Repas</small>
                </button>
                <button onClick={() => setScreen('Tâches')}>
                  {tasks.length}
                  <small>Tâches</small>
                </button>
              </div>
            </>
          ) : screen === 'Routines' ? (
            habits.map((h) => (
              <button
                className="device-list"
                key={h.id}
                onClick={() =>
                  void save(
                    makeRecord(
                      'check',
                      { habitId: h.id, date, done: !habitDone(records, h.id, date) },
                      `check:${h.id}:${date}`,
                    ),
                  ).catch(() => {})
                }
              >
                {habitDone(records, h.id, date) ? '✓' : '○'} {h.data.title}
              </button>
            ))
          ) : screen === 'Repas' ? (
            meals.map((m) => (
              <button
                className="device-list"
                key={m.id}
                onClick={() =>
                  void save({ ...m, data: { ...m.data, status: 'eaten', date } }).catch(() => {})
                }
              >
                ◌ {m.data.title}
              </button>
            ))
          ) : screen === 'Courses' ? (
            ofKind(records, 'shopping').map((s) => (
              <button
                className="device-list"
                key={s.id}
                onClick={() =>
                  void save({
                    ...s,
                    data: { ...s.data, checked: !s.data.checked, boughtAt: s.data.checked ? '' : date },
                  }).catch(() => {})
                }
              >
                {s.data.checked ? '✓' : '○'} {s.data.name} · {s.data.quantity} {s.data.unit}
              </button>
            ))
          ) : screen === 'Tâches' ? (
            <>
              {tasks.map((t) => (
                <button
                  className="device-list"
                  key={t.id}
                  onClick={() =>
                    void save({ ...t, data: { ...t.data, doneDates: [...t.data.doneDates, date] } }).catch(
                      () => {},
                    )
                  }
                >
                  ○ {t.data.title}
                </button>
              ))}
              <button
                className="device-list"
                onClick={() =>
                  void save(
                    makeRecord('task', {
                      title: 'Ranger cinq minutes',
                      category: 'Studio',
                      priority: 'Douce',
                      due: date,
                      repeat: 'none',
                      reminder: '',
                      doneDates: [],
                      subtasks: [],
                      created: date,
                    }),
                  ).catch(() => {})
                }
              >
                + Ranger cinq minutes
              </button>
            </>
          ) : (
            <p>Le fil famille réel se consulte dans l’espace famille connecté.</p>
          )}
        </main>
        <nav>
          {['Accueil', 'Routines', 'Repas', 'Courses', 'Tâches', 'Famille'].map((s) => (
            <button key={s} className={screen === s ? 'active' : ''} onClick={() => setScreen(s)}>
              {s}
            </button>
          ))}
        </nav>
      </div>
      <a href="/">Retour à l’application</a>
    </div>
  );
}
