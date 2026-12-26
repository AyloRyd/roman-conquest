/**
 * Новая версия сайта. Её скачивает service worker и сразу включает (skipWaiting в vite.config.ts).
 * Главное меню при этом перезагружается само; партию не трогаем: новая версия откроется при следующем заходе.
 */
export function followUpdates() {
  const worker = navigator.serviceWorker;
  if (!worker) return;

  // при самом первом заходе страница и так новая
  let old = !!worker.controller;
  worker.addEventListener('controllerchange', () => {
    if (old && document.querySelector('.version') && !document.querySelector('[role="dialog"]')) location.reload();
    old = true;
  });

  // на телефоне игру не закрывают, а сворачивают: спрашиваем о новой версии, когда к ней вернулись
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void worker.getRegistration().then((found) => found?.update()).catch(() => {});
  });
}
