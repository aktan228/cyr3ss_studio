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
        <img class="header-wordmark" src="/brand/cyr3s-wordmark-only.png" alt="CYR3S.com" width="180" height="60" />
        <img class="header-wordmark-copy header-cyan" src="/brand/cyr3s-wordmark-only.png" alt="" aria-hidden="true" width="180" height="60" />
        <img class="header-wordmark-copy header-red" src="/brand/cyr3s-wordmark-only.png" alt="" aria-hidden="true" width="180" height="60" />
      </a>
      <nav aria-label="Main navigation">
        <button class="menu-projects" disabled title="Projects coming soon">PROJECTS</button>
        <a href="https://www.instagram.com/cyr3s_com/" target="_blank" rel="noopener noreferrer">CONTACT ↗</a>
      </nav>
    </header>
    <p class="home-interaction-hint">DRAG TO ROTATE</p>
    <footer class="empty-menu-footer"><span id="home-phase">01 / FIRST LIGHT</span><span>AI · DIGITAL PRODUCTS · AUTOMATION</span></footer>
  </main>`;
}

export function showEmptyMenu() {
  const menu = document.querySelector<HTMLElement>('#first-light');
  if (menu) { menu.inert = false; menu.classList.add('is-visible'); }
}
