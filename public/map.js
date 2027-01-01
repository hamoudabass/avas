const $ = (id) => document.getElementById(id)
const svg = $('map')
export let precision = null
let data,
  x = 1170,
  y = 300,
  w = 1060,
  drag,
  last
export const coordinates = (id) => {
  const [a, b] = data[id]
  return [(11.16 - b / 1e5).toFixed(5), (42.7 + a / 1e5).toFixed(5)]
}
function render() {
  const h = (w * svg.clientHeight) / (svg.clientWidth || 1)
  svg.setAttribute('viewBox', [x - w / 2, y - h / 2, w, h].join(' '))
  $('dot').setAttribute('r', last ? w / 95 : 0)
}
function reset() {
  x = 1170
  y = 300
  w = Math.max(1060, (680 * svg.clientWidth) / (svg.clientHeight || 1))
  render()
}
export function highlight(id, center = false) {
  document.querySelector('polygon.active')?.classList.remove('active')
  $(id).classList.add('active')
  if (center) {
    ;[x, y] = data[id]
    w = 130
    render()
  }
  $('selected').textContent =
    'Bâtiment ' + id + ' · Centre estimé ' + coordinates(id).join(', ')
}
export async function initMap(select, warn) {
  data = await (await fetch('./ali.json')).json()
  for (const [id, [, , points]] of Object.entries(data)) {
    const p = document.createElementNS(svg.namespaceURI, 'polygon')
    p.id = id
    p.setAttribute('points', points.join(' '))
    $('buildings').append(p)
  }
  reset()
  new ResizeObserver(render).observe(svg)
  $('reset').onclick = reset
  $('plus').onclick = () => {
    w = Math.max(45, w / 1.7)
    render()
  }
  $('minus').onclick = () => {
    w = Math.min(2400, w * 1.7)
    render()
  }
  svg.onpointerdown = (e) => {
    svg.setPointerCapture(e.pointerId)
    drag = {
      x,
      y,
      a: e.clientX,
      b: e.clientY,
      id: e.target.tagName === 'polygon' ? e.target.id : null,
    }
  }
  svg.onpointermove = (e) => {
    if (!drag) return
    x = drag.x - ((e.clientX - drag.a) * w) / svg.clientWidth
    y = drag.y - ((e.clientY - drag.b) * w) / svg.clientWidth
    render()
  }
  svg.onpointercancel = () => {
    drag = null
  }
  svg.onpointerup = (e) => {
    const d = drag
    drag = null
    if (!d || Math.hypot(e.clientX - d.a, e.clientY - d.b) > 7) return
    if (w > 300) {
      const pos = new DOMPoint(e.clientX, e.clientY).matrixTransform(
        svg.getScreenCTM().inverse(),
      )
      x = pos.x
      y = pos.y
      w = 150
      render()
      $('hint').textContent = 'Touchez maintenant le contour de la maison.'
    } else if (d.id) {
      select(d.id)
    }
  }
  $('gps').onclick = () => {
    if (!navigator.geolocation)
      return warn('GPS indisponible. Sélection manuelle possible.')
    $('hint').textContent = 'Localisation en cours…'
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        const a = (c.longitude - 42.7) * 1e5,
          b = (11.16 - c.latitude) * 1e5
        if (a < 620 || a > 1730 || b < -65 || b > 665) {
          $('hint').textContent =
            'Position hors du quartier Ali. Vérifiez la carte.'
          return
        }
        precision = Math.round(c.accuracy)
        x = a
        y = b
        w = 140
        last = true
        for (const key of ['accuracy', 'dot']) {
          $(key).setAttribute('cx', x)
          $(key).setAttribute('cy', y)
        }
        $('accuracy').setAttribute('r', c.accuracy / 1.1)
        render()
        $('hint').textContent =
          'GPS ± ' +
          Math.round(c.accuracy) +
          ' m · Vérifiez et touchez la maison. Le point bleu reste sur cet appareil.'
      },
      () => {
        $('hint').textContent =
          'GPS inaccessible. Zoomez et sélectionnez la maison manuellement.'
      },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }
}
export function center() {
  return {
    lng: +(42.7 + x / 1e5).toFixed(6),
    lat: +(11.16 - y / 1e5).toFixed(6),
  }
}
export function focus(lat, lng) {
  x = (lng - 42.7) * 1e5
  y = (11.16 - lat) * 1e5
  w = 145
  render()
}
export function markers(homes, color) {
  document.querySelectorAll('#buildings .manual').forEach((p) => p.remove())
  for (const h of homes)
    if (h.building.startsWith('M-') && !$(h.building)) {
      const a = (h.lng - 42.7) * 1e5,
        b = (11.16 - h.lat) * 1e5
      const p = document.createElementNS(svg.namespaceURI, 'polygon')
      p.setAttribute(
        'points',
        [a - 4, b - 4, a + 4, b - 4, a + 4, b + 4, a - 4, b + 4].join(' '),
      )
      p.id = h.building
      p.classList.add('manual')
      data[h.building] = [a, b]
      $('buildings').append(p)
    }
  for (const p of $('buildings').children) p.style.fill = color(p.id) || ''
}
