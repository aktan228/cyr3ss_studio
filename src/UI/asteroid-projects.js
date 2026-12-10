export const asteroidProjects = [
  {
    slug: 'planet-fracture',
    title: 'Planet Fracture',
    summary: 'The journey begins with a single planet. As you move away from Home, its crust breaks apart and three fragments become stops you can approach and inspect.',
  },
  {
    slug: 'luminous-core',
    title: 'Luminous Core',
    summary: 'Cold blue light runs through the exposed interior of the fragments. Orbit this asteroid to see the contrast between the rough outer crust and the illuminated fracture surface.',
  },
  {
    slug: 'orbital-flight',
    title: 'Orbital Flight',
    summary: 'Each stop frames a different fragment. From the third asteroid, the route climbs above the Instagram installation before descending to its front.',
    links: [{ label: 'Instagram', href: 'https://www.instagram.com/cyr3s_com/' }],
  },
]

export const asteroidNumber = index => String(index + 1).padStart(2, '0')
