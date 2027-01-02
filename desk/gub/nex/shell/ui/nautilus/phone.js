// Which client this page is, settled before anything is drawn.
//
// The room's bar is built twice over: a row of small marks for a pointer, and
// a row of big ones for a thumb. Which one a page gets is said in a class on
// the root, because the stylesheet cannot work it out for itself -- gmux
// settles the same question with ?m=1 and ?m=0, and a query is the one thing
// a media query cannot read.
//
// It lives here, in the head, rather than with the rest of the room's script
// at the foot of the body. The answer has to be on the element before the
// first paint: from the body the class landed after the bar had already been
// laid out for a pointer, and a phone watched the desktop bar draw and then
// jump to the thumb's one. Nothing here touches the document beyond the root
// element, which is the one thing that exists this early.
//
// The test is the explorer's own, spelled exactly as +PS_MOBILE spells it
// (see browse.js), and published under the name the explorer publishes it
// under -- because this runs FIRST and the explorer reads this answer rather
// than working out a second one. Mobile and desktop are separate interfaces,
// not one that stretches, so exactly one test chooses between them:
//
//   `finger` is coarse AND no fine pointer anywhere, so a touchscreen laptop
//   keeps its mouse and its desktop. ?m=1 / ?m=0 force either.
(function () {
  var mq = function (q) {
    try { return window.matchMedia(q).matches; } catch (_) { return false; }
  };

  var mobile = (function () {
    if (/[?&]m=1/.test(location.search)) return true;
    if (/[?&]m=0/.test(location.search)) return false;
    var finger = mq('(pointer: coarse)') && !mq('(any-pointer: fine)');
    var touch = (navigator.maxTouchPoints || 0) > 0;
    var small = ((window.screen && window.screen.width) || 9999) <= 900;
    return finger || mq('(max-width: 720px)') || (touch && small);
  })();

  // ONCE, and never again for the life of the page. Dragging a window across
  // 720px is not a change of client: the client is BUILT at load -- its tray
  // or its grid, its phone workspace or its tiled one -- and nothing rebuilds
  // it on a resize. Following the width with the class alone put the phone's
  // stylesheet over the desktop's client, which is a room whose bar has
  // jumped to the top of a workspace that is still tiled.
  document.documentElement.classList.toggle('phone', mobile);

  // the room's script and the explorer both ask this, and both ask it here.
  // One name for it, the explorer's: a second name is a second thing to keep
  // in step, which is the whole fault this file caused.
  try { window.PsMobile = mobile; } catch (_) {}
})();
