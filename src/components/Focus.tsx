import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useFlow } from '../state';
export function Focus() {
  const { scope } = useFlow();
  const key = `flow-focus:${scope}`;
  const [initial] = useState(() => {
    try {
      const s = JSON.parse(sessionStorage.getItem(key) || 'null');
      return s &&
        typeof s.seconds === 'number' &&
        s.seconds >= 0 &&
        s.seconds <= 300 &&
        (s.end === null || typeof s.end === 'number')
        ? s
        : { seconds: 300, end: null };
    } catch {
      return { seconds: 300, end: null };
    }
  });
  const [seconds, setSeconds] = useState<number>(initial.seconds),
    [end, setEnd] = useState<number | null>(initial.end);
  useEffect(() => {
    sessionStorage.setItem(key, JSON.stringify({ seconds, end }));
  }, [key, seconds, end]);
  useEffect(() => {
    if (!end) return;
    const tick = () => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSeconds(s);
      if (!s) setEnd(null);
    };
    tick();
    const id = setInterval(tick, 300);
    return () => clearInterval(id);
  }, [end]);
  useEffect(()=>{const url=new URL(location.href);if(url.searchParams.get("focus")==="1"){document.getElementById("flow-focus")?.scrollIntoView({block:"center"});url.searchParams.delete("focus");history.replaceState(null,"",url);}},[]);
  return (
    <div className="focus-card" id="flow-focus">
      <div>
        <p className="eyebrow">UN PETIT ÉLAN</p>
        <h3>Juste cinq minutes.</h3>
        <p>
          Une surface à ranger, quelques assiettes…
          <br />
          Vous pouvez vous arrêter après.
        </p>
      </div>
      <div className="timer">
        <span role="timer" aria-label="Temps restant">
          {Math.floor(seconds / 60)
            .toString()
            .padStart(2, '0')}
          :{(seconds % 60).toString().padStart(2, '0')}
        </span>
        <div className="button-row">
          <button
            className="button small"
            onClick={() => (end ? setEnd(null) : setEnd(Date.now() + (seconds || 300) * 1000))}
          >
            {end ? <Pause size={14} /> : <Play size={14} />} {end ? 'Pause' : 'Commencer'}
          </button>
          <button
            className="icon-button"
            aria-label="Réinitialiser le minuteur"
            onClick={() => {
              setEnd(null);
              setSeconds(300);
            }}
          >
            <RotateCcw size={16} />
          </button>
        </div>
        {seconds === 0 && <small role="status">Cinq minutes pour vous. C’est déjà bien.</small>}
      </div>
    </div>
  );
}
