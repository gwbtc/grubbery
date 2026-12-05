//  push.js: keep this browser subscribed to this ship's notifications.
//
//  A Web Push subscription belongs to a browser-and-origin pair, not to any
//  one app, so the shell owns it: every shell page loads this, and any of
//  them is enough to keep the device subscribed.
//
//  Three kernel routes do the work. /grubbery/push/sw is the service worker
//  that receives a push and shows it, /vapid-key is the key subscriptions
//  are minted against, and /subscribe is where the browser's endpoint is
//  handed to the ship.
//
//  ensure() is silent and runs on load: with permission already granted it
//  registers and subscribes, and re-subscribes if the ship's key rotated.
//  enable() is for a button, because Chrome refuses a permission request
//  that no user gesture asked for.
(function () {
  var SW = '/grubbery/push/sw';
  var KEY = '/grubbery/push/vapid-key';
  var SUB = '/grubbery/push/subscribe';

  function b64ToBytes(s) {
    var pad = '='.repeat((4 - (s.length % 4)) % 4);
    var raw = atob((s + pad).split('-').join('+').split('_').join('/'));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function bytesToB64(buf) {
    var bytes = new Uint8Array(buf), s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).split('+').join('-').split('/').join('_').split('=').join('');
  }

  function supported() {
    return 'serviceWorker' in navigator && 'PushManager' in window;
  }

  //  the worker, once active. A registration that is still installing
  //  cannot be subscribed against.
  async function worker() {
    var reg = await navigator.serviceWorker.register(SW, { scope: '/' });
    if (reg.active) return reg;
    await new Promise(function (resolve) {
      var sw = reg.installing || reg.waiting;
      if (!sw) return resolve();
      sw.addEventListener('statechange', function () {
        if (sw.state === 'activated') resolve();
      });
    });
    return reg;
  }

  //  subscribe, and hand the endpoint to the ship. A subscription minted
  //  against an older key is dropped first: the ship can only push to one
  //  it still holds the private half of.
  async function subscribe(reg) {
    var want = b64ToBytes((await (await fetch(KEY)).text()).trim());
    var sub = await reg.pushManager.getSubscription();
    if (sub) {
      var have = new Uint8Array(sub.options.applicationServerKey || []);
      var same = have.length === want.length;
      for (var i = 0; same && i < want.length; i++) same = have[i] === want[i];
      if (!same) { await sub.unsubscribe(); sub = null; }
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: want
      });
    }
    await fetch(SUB, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: sub.endpoint,
        p256dh: bytesToB64(sub.getKey('p256dh')),
        auth: bytesToB64(sub.getKey('auth'))
      })
    });
    return sub;
  }

  async function ensure() {
    if (!supported() || Notification.permission !== 'granted') return false;
    try {
      await subscribe(await worker());
      return true;
    } catch (e) {
      console.error('[push] subscribe failed', e);
      return false;
    }
  }

  //  for a button: ask, then subscribe. Returns the permission either way,
  //  so a caller can tell a refusal from a failure.
  async function enable() {
    if (!supported()) return 'unsupported';
    var perm = Notification.permission;
    if (perm === 'default') perm = await Notification.requestPermission();
    if (perm !== 'granted') return perm;
    return (await ensure()) ? 'granted' : 'failed';
  }

  window.grubberyPush = { ensure: ensure, enable: enable, supported: supported };
  ensure();
})();
