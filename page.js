// Filled in by site/prepare.mjs when a new installer is added.
const INSTALLER = { size: '163 MB', sha256: 'e12da2ce888049f2c1944f27322aa2ebc21769aa622e05ac88565a2049182215' }

// What each recording says. The recordings come from site/make-voices.mjs.
const LINES = {
  Nora: 'Your report is ready. I saved it in Documents.',
  Ivy: 'I found three flights under two hundred pounds.',
  Maya: 'That file is in your Downloads folder. Shall I move it?',
  Elena: 'All the tests pass now. It was one missing comma.',
  Zara: 'Your poster is done. I made the offer bigger.',
  Theo: 'I need your okay before I delete those four files.',
  Sam: 'The meeting notes are typed up, with three things to do.',
  Omar: 'Your budget adds up now. Two rows were counted twice.',
  Leo: 'I have filled in the form. Have a look before I send it.',
  Jonas: 'The setting you want is right here. I have put a ring around it.',
}
const HELLO = "Hi, I'm Pip. Ask me for something, and I'll tell you when it's done."

const $ = (selector) => document.querySelector(selector)
const $$ = (selector) => [...document.querySelectorAll(selector)]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

// The menu gets out of the way ------------------------------------------------

let before = 0
addEventListener(
  'scroll',
  () => {
    if (Math.abs(scrollY - before) < 6) return
    $('.island').classList.toggle('away', scrollY > before && scrollY > 300)
    before = scrollY
  },
  { passive: true },
)

// Pip, solid and lit --------------------------------------------------------

const pips = ['#hero-pip', '#end-pip'].map((id, i) => {
  const box = $(id)
  const canvas = box.querySelector('canvas')
  const pip = createPip(canvas, { still: calm, tilt: i ? -0.06 : 0.04 })
  if (!pip) box.classList.add('plain')
  return { box, pip }
}).filter((p) => p.pip)

if (!calm) {
  addEventListener('pointermove', (e) => {
    for (const { box, pip } of pips) {
      const r = box.getBoundingClientRect()
      const reach = (value) => Math.max(-1, Math.min(1, value))
      pip.look(reach((e.clientX - r.left - r.width / 2) / (innerWidth * 0.5)), reach((e.clientY - r.top - r.height / 2) / (innerHeight * 0.6)))
    }
  })
  // With nothing to follow, Pip looks around by itself.
  if (!matchMedia('(hover: hover)').matches) {
    setInterval(() => pips.forEach(({ pip }) => pip.look(Math.random() * 1.2 - 0.6, Math.random() * 0.6 - 0.2)), 2300)
  }
}

// Pip speaks. Its mouth and the bars follow how loud the recording is ---------

const audio = new Audio()
let pressed = null
let playing = null
const loudness = (name, time) => Number(LOUDNESS[name]?.[Math.floor(time * 30)] ?? 0) / 9

function quiet() {
  audio.pause()
  pressed?.setAttribute('aria-pressed', 'false')
  pressed = playing = null
  for (const { pip } of pips) pip.speak(0)
}

function follow() {
  if (!playing) return
  const level = loudness(playing, audio.currentTime)
  if (playing === 'hello') pips[0]?.pip.speak(level * 0.9)
  else drawWave(playing, audio.currentTime / (audio.duration || 1))
  requestAnimationFrame(follow)
}

async function say(name, line, caption, button) {
  const again = pressed === button
  quiet()
  if (again) return
  $('#reel').muted = true
  soundButton.textContent = 'Watch with sound'
  audio.src = `voices/${name}.mp3`
  try {
    await audio.play()
  } catch (error) {
    if (error.name !== 'AbortError') caption.textContent = "Your browser didn't play the sound."
    return
  }
  pressed = button
  playing = name
  button.setAttribute('aria-pressed', 'true')
  caption.textContent = line
  follow()
}
audio.addEventListener('ended', quiet)

for (const button of $$('[data-say]')) button.addEventListener('click', () => void say('hello', HELLO, $('#hello-caption'), button))
for (const [name, line] of Object.entries(LINES)) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = name
  button.setAttribute('aria-pressed', 'false')
  button.addEventListener('click', () => void say(name.toLowerCase(), line, $('#voice-caption'), button))
  $('#voices').append(button)
}

const wave = $('#wave')
const ink = wave.getContext('2d')
let drawn = 'nora'
/** One bar per moment of the recording. The part you have heard is orange. */
function drawWave(name = drawn, heard = 0) {
  drawn = name
  const scale = Math.min(devicePixelRatio || 1, 2)
  const width = (wave.width = wave.clientWidth * scale)
  const height = (wave.height = wave.clientHeight * scale)
  const count = Math.max(40, Math.floor(wave.clientWidth / 11))
  const step = width / count
  const levels = LOUDNESS[name]
  for (let i = 0; i < count; i++) {
    const level = Number(levels[Math.floor((i / count) * levels.length)]) / 9
    const tall = Math.max(step * 0.5, level * height)
    ink.fillStyle = i / count < heard ? '#ff7a45' : '#33363b'
    ink.beginPath()
    ink.roundRect(i * step, (height - tall) / 2, step * 0.5, tall, step * 0.25)
    ink.fill()
  }
}
new ResizeObserver(() => drawWave()).observe(wave)

// The film --------------------------------------------------------------------

const reel = $('#reel')
const soundButton = $('#film-sound')
const pauseButton = $('#film-pause')
let stoppedByHand = calm
const play = () => void reel.play().catch(() => {})

soundButton.addEventListener('click', () => {
  if (!reel.muted) {
    reel.muted = true
    soundButton.textContent = 'Watch with sound'
    return
  }
  quiet()
  reel.currentTime = 0
  reel.muted = false
  stoppedByHand = false
  soundButton.textContent = 'Turn sound off'
  play()
})
const togglePause = () => {
  stoppedByHand = !reel.paused
  if (reel.paused) play()
  else reel.pause()
}
pauseButton.addEventListener('click', togglePause)
reel.addEventListener('click', togglePause)
const nameButton = () => (pauseButton.textContent = reel.paused ? 'Play' : 'Pause')
for (const event of ['play', 'pause']) reel.addEventListener(event, nameButton)
nameButton()
new IntersectionObserver(
  ([entry]) => {
    if (!entry.isIntersecting) reel.pause()
    else if (!stoppedByHand) play()
  },
  { threshold: 0.25 },
).observe(reel)

// The statement lights up as you read down -----------------------------------------

const statement = $('#statement')
if (!calm) {
  const sentence = statement.textContent
  statement.innerHTML = sentence.split(' ').map((word) => `<span>${word}</span>`).join(' ')
  const words = [...statement.children]
  const light = () => {
    const r = statement.getBoundingClientRect()
    const read = (innerHeight * 0.86 - r.top) / (r.height + innerHeight * 0.22)
    words.forEach((word, i) => word.classList.toggle('on', i / words.length < read))
  }
  addEventListener('scroll', light, { passive: true })
  light()
}

// Finished work -----------------------------------------------------------------------

const row = $('#row')
const arrows = $$('[data-slide]')
const ends = () => {
  arrows[0].disabled = row.scrollLeft < 8
  arrows[1].disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 8
}
for (const arrow of arrows) {
  arrow.addEventListener('click', () => {
    const one = row.children[1].offsetLeft - row.children[0].offsetLeft
    const many = Math.max(1, Math.floor(row.clientWidth / one) - 1)
    row.scrollBy({ left: Number(arrow.dataset.slide) * one * many, behavior: calm ? 'auto' : 'smooth' })
  })
}
row.addEventListener('scroll', ends, { passive: true })
addEventListener('resize', ends)
ends()

// Pip fills in a form until the visitor takes the mouse ----------------------

const stage = $('#stage')
const pointer = $('#pointer')
const fields = [...stage.querySelectorAll('[data-field]')]
const TEXT = ['Mill Lane Bakery', 'Leave by the green door']
let run = 0 // Every start or stop gets a new number, so an older one knows to end.
let visible = false
let moved = 0

const INVITE = matchMedia('(hover: hover)').matches ? 'Try it: move your mouse into the picture.' : 'Try it: tap the picture.'
$('#try').textContent = INVITE

const pause = (ms) => new Promise((done) => setTimeout(done, ms))

function reset() {
  fields[0].textContent = ''
  fields[1].textContent = ''
  fields[2].textContent = 'Save order'
  fields[2].classList.remove('done')
  for (const f of fields) f.classList.remove('active')
}

function goTo(field) {
  const s = stage.getBoundingClientRect()
  const f = field.getBoundingClientRect()
  pointer.style.transform = `translate(${f.left - s.left + f.width * 0.62}px, ${f.top - s.top + f.height * 0.5}px)`
}

async function work() {
  const mine = ++run
  const stopped = () => mine !== run
  stage.classList.add('busy')
  $('#stage-note').textContent = 'Pip is using the mouse'
  $('#try').textContent = INVITE
  while (!stopped()) {
    reset()
    await pause(700)
    for (const [i, text] of TEXT.entries()) {
      if (stopped()) return
      goTo(fields[i])
      await pause(850)
      if (stopped()) return
      fields[i].classList.add('active')
      for (const letter of text) {
        if (stopped()) return
        fields[i].textContent += letter
        await pause(55)
      }
      fields[i].classList.remove('active')
    }
    if (stopped()) return
    goTo(fields[2])
    await pause(950)
    if (stopped()) return
    fields[2].textContent = 'Saved'
    fields[2].classList.add('done')
    await pause(2600)
  }
}

function takeOver() {
  if (!stage.classList.contains('busy')) return
  run++
  // Stop where it is, not where it was going.
  const at = getComputedStyle(pointer).transform
  pointer.style.transition = 'none'
  pointer.style.transform = at
  void pointer.offsetWidth
  pointer.style.transition = ''
  stage.classList.remove('busy')
  $('#stage-note').textContent = "You're in control"
  $('#try').textContent = 'Pip stopped, and the mouse is yours.'
}

if (calm) {
  fields[0].textContent = TEXT[0]
  fields[1].textContent = TEXT[1]
  goTo(fields[2])
  stage.classList.add('busy')
  $('#try').textContent = ''
} else {
  let again = 0
  const startSoon = (ms) => {
    clearTimeout(again)
    again = setTimeout(() => {
      moved = 0
      if (visible && !stage.classList.contains('busy')) void work()
    }, ms)
  }
  stage.addEventListener('pointermove', (e) => {
    // Scrolling past is not taking over.
    if (e.pointerType !== 'mouse') return
    moved += Math.abs(e.movementX) + Math.abs(e.movementY)
    if (moved > 24) {
      takeOver()
      clearTimeout(again)
    }
  })
  stage.addEventListener('click', (e) => {
    takeOver()
    if (e.pointerType !== 'mouse') startSoon(3500)
  })
  stage.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && startSoon(1500))
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !visible) return
    takeOver()
    startSoon(3500)
  })
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting
      if (visible) return startSoon(200)
      run++
      stage.classList.remove('busy')
    },
    { threshold: 0.35 },
  ).observe(stage)
}

// Download details -----------------------------------------------------------

if (INSTALLER.size) for (const el of document.querySelectorAll('[data-size]')) el.textContent = `${INSTALLER.size}. `
if (INSTALLER.sha256) {
  $('[data-hash]').textContent = INSTALLER.sha256
  $('[data-check]').hidden = false
}
