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
(function () {
  var mq = window.matchMedia('(max-width: 720px)');
  var forced = /[?&]m=([01])/.exec(location.search);

  function onPhone() {
    return forced === null ? mq.matches : forced[1] === '1';
  }

  function mark() {
    document.documentElement.classList.toggle('phone', onPhone());
  }

  // the room's own script asks the same question later, and asks it here:
  // two readings of the width that could disagree is how a mobile workspace
  // ends up under a pointer's bar
  window.onPhone = onPhone;

  // dragging a window across the width, or turning a phone, is a change of
  // client -- the class follows without a reload
  mq.addEventListener('change', mark);
  mark();
})();
