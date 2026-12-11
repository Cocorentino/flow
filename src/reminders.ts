import { useEffect } from 'react';
import { useFlow } from './state';
import { ofKind } from './domain/model';
import { habitDue, habitDone, taskDone, taskDue } from './domain/logic';
export function useReminders() {
  const { settings, records, date, scope } = useFlow();
  useEffect(() => {
    if (!settings.notifications) return;
    const tick = async () => {
      if (document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
      const time = new Intl.DateTimeFormat('fr-FR', {
        timeZone: 'Europe/Ljubljana',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date());
      const reminders = [
        ...ofKind(records, 'habit').filter((h) => habitDue(h, date) && !habitDone(records, h.id, date)),
        ...ofKind(records, 'task').filter((t) => taskDue(t, date) && !taskDone(t, date)),
      ]
        .filter((r) => r.data.reminder === time)
        .map((r) => ({ id: r.id, title: r.data.title }));
      if (
        settings.health &&
        settings.healthReminder === time &&
        !ofKind(records, 'health').some((r) => r.data.date === date && r.data.taken)
      )
        reminders.push({
          id: 'private-reminder',
          title: 'Votre rappel personnel est disponible dans « Pour moi ».',
        });
      for (const r of reminders) {
        const key = `flow-notified:${scope}:${date}:${r.id}`;
        if (localStorage.getItem(key)) continue;
        localStorage.setItem(key, '1');
        const reg = await navigator.serviceWorker?.getRegistration();
        if (reg)
          await reg.showNotification('Un petit pas pour vous', {
            body: r.title,
            tag: r.id,
            icon: '/icons/icon-192.png',
          });
        else new Notification('Un petit pas pour vous', { body: r.title, tag: r.id });
      }
    };
    void tick().catch(() => {});
    const t = setInterval(() => void tick().catch(() => {}), 15000);
    return () => clearInterval(t);
  }, [settings.notifications, settings.health, settings.healthReminder, records, date, scope]);
}
