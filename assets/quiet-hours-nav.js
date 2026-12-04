(() => {
  const nav = document.querySelector('.qh-nav');
  if (!nav) return;

  const menus = [...nav.querySelectorAll('.qh-menu')];
  const closeExcept = (activeMenu) => {
    for (const menu of menus) {
      if (menu !== activeMenu) menu.open = false;
    }
  };

  // An open group remains usable as a native disclosure without JavaScript.
  nav.addEventListener('click', (event) => {
    const menu = event.target.closest('.qh-menu');
    if (menu) closeExcept(event.target.closest('a') ? null : menu);
  });

  document.addEventListener('pointerdown', (event) => {
    if (!nav.contains(event.target)) closeExcept(null);
  });

  nav.addEventListener('focusout', (event) => {
    if (event.relatedTarget) closeExcept(event.relatedTarget.closest('.qh-menu'));
  });

  nav.addEventListener('keydown', (event) => {
    const menu = event.target.closest('.qh-menu');
    if (!menu) return;
    const trigger = menu.querySelector('summary');

    if (event.key === 'Escape' && menu.open) {
      event.preventDefault();
      menu.open = false;
      trigger.focus();
      return;
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    closeExcept(menu);
    menu.open = true;
    const links = [...menu.querySelectorAll('a')];
    const current = links.indexOf(event.target);
    const next = event.key === 'ArrowDown' ? current + 1 : (current < 0 ? -1 : current - 1);
    links[(next + links.length) % links.length].focus();
  });
})();
