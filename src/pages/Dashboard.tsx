import { ArrowUpRight, Sparkles, Leaf, Check, Utensils, CloudSun, MapPin } from 'lucide-react';
import { useFlow } from '../state';
import { ofKind } from '../domain/model';
import { habitDone, habitDue, progress, taskDone, taskDue } from '../domain/logic';
import { dateLabel, weekDays, weekStart } from '../domain/dates';
import { HabitRow } from './Habits';
import { Focus } from '../components/Focus';
import { Weather } from '../components/Weather';
import { Empty, LinkButton, PageHeading, Pill, SectionTitle } from '../components/ui';
import type { Page } from '../App';

export function Dashboard({ go }: { go: (page: Page) => void }) {
  const { records, date, settings, setSettings } = useFlow();
  const p = progress(records, date);
  const habits = ofKind(records, 'habit').filter((h) => habitDue(h, date));
  const next = habits.find((h) => !habitDone(records, h.id, date));
  const meals = ofKind(records, 'meal').filter(
    (m) => m.data.week === weekStart(date) && m.data.status === 'planned',
  );
  const tasks = ofKind(records, 'task').filter((t) => taskDue(t, date) && !taskDone(t, date));
  return (
    <>
      <PageHeading
        eyebrow={dateLabel(date).toLocaleUpperCase('fr-FR')}
        title="On y va doucement."
        description="Un petit pas suffit pour commencer."
      >
        {' '}
        <button
          className={`gentle-toggle ${settings.gentle ? 'active' : ''}`}
          aria-pressed={settings.gentle}
          onClick={() => setSettings({ gentle: !settings.gentle })}
        >
          <Leaf size={17} />
          {settings.gentle ? 'Mode tout doux activé' : 'Journée à petite énergie ?'}
        </button>
      </PageHeading>
      <section className="hero">
        <div className="hero-content">
          <Pill>
            <Sparkles size={13} /> À VOTRE RYTHME
          </Pill>
          <h2>
            {p.done === p.total && p.total
              ? 'De belles petites victoires.'
              : 'Pas besoin de tout faire.\nJuste de commencer.'}
          </h2>
          <p>
            {next
              ? `Le prochain petit pas : ${next.data.cue.toLowerCase()}`
              : 'Prenez un moment pour vous. Vous avez le droit de souffler.'}
          </p>
          <button className="button primary" onClick={() => go('routines')}>
            {next ? 'Mon premier petit pas' : 'Voir mes routines'}
            <ArrowUpRight size={18} />
          </button>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="arch">
            <svg viewBox="0 0 200 220">
              <path d="M99 210C90 152 118 100 111 32" fill="none" stroke="#53715b" strokeWidth="3" />
              <path d="M105 172C45 173 32 132 40 114C86 108 109 135 105 172Z" fill="#82967a" />
              <path d="M105 144C142 150 170 122 163 98C126 95 108 118 105 144Z" fill="#657d60" />
              <path d="M110 107C74 107 55 83 61 65C89 62 110 78 110 107Z" fill="#a9b99b" />
              <path d="M112 77C141 75 150 49 143 34C119 35 111 55 112 77Z" fill="#7e9871" />
              <circle cx="58" cy="38" r="22" fill="#e5c79c" />
              <path d="M46 212h106" stroke="#53715b" strokeWidth="2" />
            </svg>
          </div>
          <span className="art-note">grandir, tranquillement</span>
        </div>
      </section>
      <div className="stat-row">
        <div>
          <span className="stat-icon sage">
            <Check size={20} />
          </span>
          <div>
            <strong>
              {p.done}
              <small> / {p.total}</small>
            </strong>
            <span>routines du jour</span>
          </div>
        </div>
        <div>
          <span className="stat-icon peach">
            <Utensils size={20} />
          </span>
          <div>
            <strong>
              {meals.length}
              <small> repas</small>
            </strong>
            <span>prêts à être choisis</span>
          </div>
        </div>
        <div>
          <span className="stat-icon lavender">
            <Leaf size={20} />
          </span>
          <div>
            <strong>
              {tasks.length}
              <small> à faire</small>
            </strong>
            <span>une chose à la fois</span>
          </div>
        </div>
      </div>
      <div className="dashboard-columns">
        <div>
          <section className="panel">
            <SectionTitle title="Les petits pas du jour">
              <LinkButton onClick={() => go('routines')}>Tout voir</LinkButton>
            </SectionTitle>
            <div className="progress-caption">
              <span>Chaque geste compte.</span>
              <strong>{p.percent} %</strong>
            </div>
            <div className="progress-track">
              <span style={{ width: `${p.percent}%` }} />
            </div>
            {(settings.gentle
              ? habits.filter((h) => !habitDone(records, h.id, date)).slice(0, 1)
              : habits.slice(0, 4)
            ).map((h) => (
              <HabitRow key={h.id} habit={h} date={date} compact />
            ))}
            {!habits.length && (
              <Empty
                title="Votre rythme commence ici"
                action={
                  <button className="button" onClick={() => go('routines')}>
                    Créer une habitude
                  </button>
                }
              />
            )}
          </section>
          <Focus />
        </div>
        <aside>
          <section className="panel week-card">
            <SectionTitle title="Votre semaine">
              <span className="small-text muted">Sans pression</span>
            </SectionTitle>
            <div className="week-bars">
              {weekDays(date).map((d) => {
                const n = progress(records, d);
                return (
                  <div key={d} className={date === d ? 'current' : ''}>
                    <div className="bar-track">
                      <span style={{ height: `${n.percent}%` }} />
                    </div>
                    <small>{dateLabel(d, { weekday: 'short' }).slice(0, 1)}</small>
                  </div>
                );
              })}
            </div>
            <p>
              {p.done
                ? `${p.done} geste${p.done > 1 ? 's' : ''} pour vous aujourd’hui. Bien joué.`
                : 'Un nouveau jour, une nouvelle occasion.'}
            </p>
          </section>
          <section className="meal-preview">
            <span className="eyebrow">À TABLE, SANS SE COMPLIQUER</span>
            <span className="food-doodle" aria-hidden="true">
              {meals.length ? '🍝' : '🍋'}
            </span>
            <h3>{meals[0]?.data.title ?? 'Et si on prévoyait un bon repas ?'}</h3>
            <p>Choisissez selon votre envie. Le planning peut attendre.</p>
            <LinkButton onClick={() => go('repas')}>
              {meals.length ? 'Choisir mon repas' : 'Explorer les recettes'}
            </LinkButton>
          </section>
        </aside>
      </div>
      {!settings.gentle && (
        <div className="bottom-note">
          <MapPin size={15} />
          <span>Maribor, Slovénie</span>
          <span>·</span>
          <Weather />
        </div>
      )}
    </>
  );
}
