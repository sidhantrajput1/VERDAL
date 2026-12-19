import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

const demoMeasurements = {
  chest: [96, 102, 108, 114],
  length: [68, 70, 72, 74],
  shoulder: [42, 44, 46, 48],
  sleeve: [20, 21, 22, 23],
}
const sizes = ['S', 'M', 'L', 'XL']
const labels = { chest: 'Chest', length: 'Length', shoulder: 'Shoulder', sleeve: 'Sleeve' }

export default function SizeChartModal({ product, onClose }) {
  const closeButton = useRef(null)
  const measurements = product.measurements
  const illustrative = !measurements

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButton.current?.focus()
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Tab') {
        event.preventDefault()
        closeButton.current?.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  return (
    <div className="size-chart-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="size-chart-modal" role="dialog" aria-modal="true" aria-labelledby="size-chart-title">
        <div className="size-chart-heading">
          <div><p className="eyebrow">VERDEL Size Guide</p><h2 id="size-chart-title">Find Your Perfect Fit</h2></div>
          <button ref={closeButton} type="button" aria-label="Close size chart" onClick={onClose}><X size={21} /></button>
        </div>
        <p>Garment measurements in centimetres.</p>
        {illustrative && <p className="measurement-warning">Illustrative demo measurements only. Product-specific measurements must be confirmed before sale.</p>}
        <div className="size-chart-table-wrap">
          <table className="size-chart-table">
            <thead><tr><th scope="col">Measurement (cm)</th>{sizes.map((size) => <th scope="col" key={size}>{size}</th>)}</tr></thead>
            <tbody>{Object.entries(labels).map(([key, label]) => {
              const values = measurements?.[key] || demoMeasurements[key]
              return <tr key={key}><th scope="row">{label}</th>{sizes.map((size, index) => <td key={size}>{values?.[index] ?? '—'}</td>)}</tr>
            })}</tbody>
          </table>
        </div>
        <p className="size-chart-note">All measurements are garment measurements, not body measurements. Measurements may vary slightly between products.</p>
      </section>
    </div>
  )
}
