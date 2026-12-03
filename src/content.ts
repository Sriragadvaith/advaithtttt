const asset = (name: string) => import.meta.env.BASE_URL + 'media/' + name

export const media = {
  original: asset('advaith.mp4'),
  scrub: asset('advaith-scrub.mp4'),
  beginning: asset('beginning.webp'),
  evolution: asset('evolution.webp'),
  reveal: asset('reveal.webp'),
  portrait: asset('portrait.webp'),
  revealCrop: asset('reveal-crop.webp'),
  about: asset('about.webp'),
}

const email = 'sriragaddu@gmail.com'
const instagram = 'Srirag.d.advaith.072'

export const profile = {
  introduction: 'The Evolution is a record of my physical transformation and the discipline behind it.',
  contact: [
    { label: 'Email', url: `mailto:${email}`, detail: email },
    { label: 'Instagram', url: `https://www.instagram.com/${instagram}/`, detail: `@${instagram}` },
    { label: 'YouTube', url: '' },
  ],
}

export const chapters = [
  { id: 'beginning', number: '01', title: 'The Beginning', still: media.beginning, time: '00:00' },
  { id: 'evolution', number: '02', title: 'The Evolution', still: media.evolution, time: '00:07' },
  { id: 'reveal', number: '03', title: 'The Reveal', still: media.reveal, time: '00:11' },
] as const
