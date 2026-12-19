import { BadgeCheck, Ruler, RefreshCw, Truck } from 'lucide-react'

const points = [
  { icon: BadgeCheck, title: 'Quality checked', text: 'Products are checked before dispatch.' },
  { icon: Ruler, title: 'Clear sizing', text: 'Garment measurements are shared where available.' },
  { icon: RefreshCw, title: 'Exchange details', text: 'Review eligibility and terms before ordering.' },
  { icon: Truck, title: 'Pan-India shipping', text: 'Delivery to serviceable Indian PIN codes.' },
]

export default function BrandTrustStrip() {
  return (
    <section className="brand-trust-strip" aria-label="Shopping information">
      {points.map(({ icon: Icon, title, text }) => (
        <article key={title}>
          <Icon size={23} strokeWidth={1.5} aria-hidden="true" />
          <div><h3>{title}</h3><p>{text}</p></div>
        </article>
      ))}
    </section>
  )
}
