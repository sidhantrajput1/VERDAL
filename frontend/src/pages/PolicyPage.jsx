import { Link, useParams } from 'react-router-dom'
import SEO from '../components/SEO'
import { businessDetails } from '../config/business'

const policies = {
  shipping: {
    title: 'Shipping Policy',
    intro: 'This draft describes the information customers should review before placing an order. Confirm business timelines and charges before launch.',
    sections: [
      ['Dispatch', businessDetails.dispatchTimeline || 'Dispatch timelines have not been configured. Confirm the estimate shown by customer support before ordering.'],
      ['Delivery estimates', businessDetails.deliveryTimeline || 'Delivery timelines vary by PIN code and carrier. A verified estimate is not currently configured.'],
      ['Shipping charges', 'The checkout displays the shipping amount calculated for the current order. Free-shipping thresholds and charges are configured on the server.'],
      ['PIN code serviceability', 'Delivery is available only to serviceable PIN codes. The serviceability lookup must be configured before this can be confirmed.'],
      ['Delays and exceptions', 'Carrier disruptions, weather, public holidays, and incomplete delivery information may affect delivery estimates. Contact support using the configured contact details below.'],
    ],
  },
  exchanges: {
    title: 'Return & Exchange Policy',
    intro: 'This draft is not a substitute for the final published policy. The exchange window and eligibility rules must be verified by VERDEL before accepting orders.',
    sections: [
      ['Exchange window', businessDetails.exchangeWindow || 'The exchange window has not been configured. Please confirm eligibility with customer support before ordering.'],
      ['Eligibility', 'Final eligibility conditions, product condition requirements, and any excluded products must be confirmed and published before launch.'],
      ['Damaged or incorrect items', 'Contact customer support with the order reference and clear photos of the item and packaging. Support contact details must be configured before launch.'],
      ['Refunds', 'The applicable refund method and processing timeline depend on the final policy and payment provider. No refund timeline is currently configured here.'],
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    intro: 'VERDEL should complete and legally review this privacy notice before launch. This draft reflects the information requested by the current store experience.',
    sections: [
      ['Information used for orders', 'The checkout requests name, mobile number, delivery address, optional email, and selected products so an order or WhatsApp enquiry can be prepared.'],
      ['Payment processing', 'Online payments are intended to be handled through Razorpay. Payment credentials must be entered only in the provider checkout; this application does not request card PINs or UPI PINs.'],
      ['Storage and service providers', 'Order, account, and newsletter data are stored by the configured VERDEL backend and database. Add the final hosting, analytics, email, and image-delivery providers to this notice before launch.'],
      ['Security and rights', 'Describe the safeguards, retention period, access/correction/deletion process, and customer contact channel after those practices are confirmed.'],
      ['Contact', businessDetails.email || 'A privacy contact email has not been configured.'],
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    intro: 'These draft terms require review against applicable Indian consumer protection and e-commerce requirements before launch.',
    sections: [
      ['Product information', 'Product descriptions, size availability, prices, and stock are provided by the VERDEL catalog. Demo inventory is identified as demo and must not be sold as verified stock.'],
      ['Pricing and orders', 'The server recalculates product prices, shipping, coupons, and availability when an order is submitted. An order enquiry sent through WhatsApp is not a confirmed or paid order.'],
      ['Payment and cancellations', 'Razorpay payments are confirmed only after server-side signature verification. Cancellation, refund, and order-acceptance terms must be completed in the final policy.'],
      ['Liability and disputes', 'Final liability, governing law, and dispute-resolution language must be reviewed by qualified counsel for the operating business.'],
      ['Business details', businessDetails.address || 'Registered business name and address have not been configured.'],
    ],
  },
  grievance: {
    title: 'Grievance Officer Details',
    intro: 'The following details must be completed and reviewed before launch. No officer or registered address has been supplied to this application.',
    sections: [
      ['Officer name', businessDetails.grievanceName || 'Not configured'],
      ['Contact email', businessDetails.grievanceEmail || 'Not configured'],
      ['Contact phone', businessDetails.grievancePhone || 'Not configured'],
      ['Registered business address', businessDetails.address || 'Not configured'],
      ['Response process', 'Add the applicable grievance submission and response timelines after confirming the operating process and legal requirements.'],
    ],
  },
}

export default function PolicyPage() {
  const { policy } = useParams()
  const content = policies[policy]
  if (!content) return <main className="empty-page"><h1>Policy not found</h1><Link className="button primary" to="/">Return Home</Link></main>
  return (
    <main className="content-page policy-page">
      <SEO title={`${content.title} | VERDEL India`} description={`${content.title} for the VERDEL online store.`} />
      <p className="eyebrow">VERDEL Information</p>
      <h1>{content.title}</h1>
      <p className="policy-draft-notice">Draft — complete business-specific details and obtain applicable legal review before launch.</p>
      <p className="policy-intro">{content.intro}</p>
      {content.sections.map(([heading, body]) => <section key={heading}><h2>{heading}</h2><p>{body}</p></section>)}
      <Link to="/contact" className="text-link">Contact VERDEL Support</Link>
    </main>
  )
}
