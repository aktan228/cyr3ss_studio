export function renderEmptyMenu() {
  let seed = 193;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const stars = Array.from({ length: 115 }, () => {
    const x = 1 + random() * 98;
    const y = 7 + random() * 86;
    const opacity = .08 + random() ** 3 * .32;
    const size = random() > .93 ? 1.2 : .7;
    return `<i style="left:${x}%;top:${y}%;opacity:${opacity};width:${size}px;height:${size}px"></i>`;
  }).join('');
  return `<main class="empty-menu" id="first-light" inert aria-label="CYR3S — First light">
    <div class="first-light-stars" aria-hidden="true">${stars}</div>
    <header class="empty-menu-header">
      <a class="menu-wordmark" href="/" aria-label="CYR3S.com — back to start">
        <img class="menu-logo" src="/brand/cyr3s-logo.png" alt="CYR3S.com" width="100" height="100" />
        <img class="menu-logo-copy logo-cyan" src="/brand/cyr3s-logo.png" alt="" aria-hidden="true" width="100" height="100" />
        <img class="menu-logo-copy logo-red" src="/brand/cyr3s-logo.png" alt="" aria-hidden="true" width="100" height="100" />
      </a>
      <nav aria-label="Main navigation">
        <button class="menu-projects" disabled title="Projects coming soon">PROJECTS</button>
        <a href="https://www.instagram.com/cyr3s_com/" target="_blank" rel="noopener noreferrer">CONTACT ↗</a>
      </nav>
    </header>
    <footer class="empty-menu-footer"><span>01 / FIRST LIGHT</span><span>AI · DIGITAL PRODUCTS · AUTOMATION</span></footer>
  </main>`;
}

export function showEmptyMenu() {
  const menu = document.querySelector<HTMLElement>('#first-light');
  if (menu) { menu.inert = false; menu.classList.add('is-visible'); }
}
