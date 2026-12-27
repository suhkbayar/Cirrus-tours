import { Link } from 'react-router';
import { Page } from './TravelPages';
import './legal.css';

function LegalNav() {
  return (
    <nav className="legal-nav" aria-label="Legal pages">
      <Link to="/privacy">Privacy policy</Link>
      <Link to="/terms">Terms and conditions</Link>
      <Link to="/cancellation-policy">Cancellation and refunds</Link>
    </nav>
  );
}

function LegalHeader({ title }: { title: string }) {
  return (
    <>
      <LegalNav />
      <h1>{title}</h1>
      <p className="legal-updated">Last updated: <mark className="legal-tbd">[TBD: last updated date]</mark></p>
    </>
  );
}

export function PrivacyPage() {
  return (
    <Page title="Privacy policy">
      <article className="shell legal-page">
        <LegalHeader title="Privacy policy" />

        <section>
          <h2>Who we are</h2>
          <p>
            Cirrus Tours is a tour operator registered in Mongolia. We sell guided tours inside Mongolia, including journeys in
            the Gobi, Altai and Khövsgöl regions, and arrange trips abroad for travellers from Mongolia. For privacy purposes,
            the data controller is <mark className="legal-tbd">[TBD: registered company name]</mark>, registration number{' '}
            <mark className="legal-tbd">[TBD: company registration number]</mark>, at{' '}
            <mark className="legal-tbd">[TBD: registered address]</mark>.
          </p>
          <p>
            Questions about this policy or your personal data can be sent to{' '}
            <mark className="legal-tbd">[TBD: contact email]</mark> or{' '}
            <mark className="legal-tbd">[TBD: phone]</mark>. You can also message us through the{' '}
            <Link to="/chat">Cirrus Tours chat</Link>.
          </p>
        </section>

        <section>
          <h2>What we collect</h2>
          <p>
            When you send a booking request for a tour, or use the trip planner for a custom trip, we collect your contact name,
            email, phone number, travel dates, number of adults and children, dietary preferences and allergies, and any free-text
            notes you choose to send. Dietary preferences and allergies can be health-related. Please share only what is needed to
            arrange your meals.
          </p>
          <p>
            Customers may also submit a tour review: a name, a star rating, the review text and, optionally, a country and an email
            address. Reviews are published only after staff approval, and the email address is never published. Our abuse protection uses a salted hash of a visitor's IP address for rate limiting; we do
            not use the raw IP address for that purpose. WhatsApp and Facebook Messenger may process information when you contact
            us through them, under their own privacy policies.
          </p>
        </section>

        <section>
          <h2>Why we use it</h2>
          <p>We use personal data to:</p>
          <ul>
            <li>answer questions and contact you about a booking request;</li>
            <li>prepare, confirm and deliver a tour or custom trip;</li>
            <li>share meal-related information with the guides and caterers who prepare meals;</li>
            <li>email you a copy of your request when you send it, and tell our staff that a new request has arrived;</li>
            <li>moderate reviews and publish approved reviews;</li>
            <li>protect the website from abuse and keep its services working; and</li>
            <li>meet legal or accounting duties when those duties apply.</li>
          </ul>
          <p>
            In plain terms, we process information because you asked us to take steps towards a trip, because it is needed to
            provide a confirmed trip, because we have a legal duty, or because we have a reasonable interest in operating a safe
            service. Where consent is the appropriate basis, we will ask for it. You can withdraw consent where the law allows,
            without affecting processing that already happened.
          </p>
        </section>

        <section>
          <h2>Who we share with</h2>
          <p>
            Access is limited to Cirrus Tours staff who need the information for the purposes above. We use service providers that
            process data for us: Vercel for website hosting and image or video file storage, Neon for our PostgreSQL database, and
            Resend for sending booking emails. Dietary preferences and allergies are shared only with the guides and
            caterers who prepare meals. We do not sell booking-request data.
          </p>
        </section>

        <section>
          <h2>International transfers and retention</h2>
          <p>
            Our website runs on servers in Singapore, and our service providers may store or process data in other countries as
            well. This means personal data may be transferred across borders. We expect providers to use appropriate safeguards and contracts for those transfers, subject to the law that
            applies. WhatsApp and Facebook Messenger are separate services, so their own international-transfer terms may also apply.
          </p>
          <p>
            We keep booking requests and related records for{' '}
            <mark className="legal-tbd">[TBD: booking and customer-data retention period]</mark>. Review data is kept for{' '}
            <mark className="legal-tbd">[TBD: review retention period]</mark>, and security rate-limit hashes for{' '}
            <mark className="legal-tbd">[TBD: security-log retention period]</mark>. We delete or anonymise information when
            the relevant period ends, unless a longer period is required by law or needed to resolve a dispute.
          </p>
        </section>

        <section>
          <h2>Security and your rights</h2>
          <p>
            We use access controls, service-provider safeguards and rate limiting to reduce the risk of unauthorised access, loss
            or misuse. No online service can promise absolute security, so please avoid putting unnecessary sensitive information in
            free-text notes.
          </p>
          <p>
            Depending on the law that applies, you may ask to access, correct or delete your personal data. You may also object to
            processing, ask us to restrict it, or withdraw consent where consent is the basis. You can complain to a supervisory
            authority if you think your rights have been breached. To make a request, use the contact details above or the{' '}
            <Link to="/chat">chat page</Link>; we may need to verify your identity before responding.
          </p>
        </section>

        <section>
          <h2>Children, browser storage and changes</h2>
          <p>
            We do not knowingly ask children to submit personal data without appropriate adult involvement. If you believe a child
            sent us information by mistake, please contact us so we can review it.
          </p>
          <p>
            We do not use advertising or analytics cookies. Our localStorage remembers whether background music is on or off and
            remembers its playback position. sessionStorage holds short-lived interface state. These are strictly functional
            choices that help the site work; they are not used for advertising or analytics.
          </p>
          <p>
            Some tour pages offer a 360° view from Google Street View. It loads only when you open it. Google then receives your IP
            address and browser details and may set its own cookies, under{' '}
            <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google's privacy policy</a>.
          </p>
          <p>
            We may update this policy when our services or legal obligations change. The date at the top will show when the current
            version was last updated. For questions, contact us at{' '}
            <mark className="legal-tbd">[TBD: contact email]</mark> or use the{' '}
            <Link to="/chat">Cirrus Tours chat</Link>. You can read the{' '}
            <Link to="/terms">terms and conditions</Link> and{' '}
            <Link to="/cancellation-policy">cancellation policy</Link> as well.
          </p>
        </section>
      </article>
    </Page>
  );
}

export function TermsPage() {
  return (
    <Page title="Terms and conditions">
      <article className="shell legal-page">
        <LegalHeader title="Terms and conditions" />

        <section>
          <h2>About us</h2>
          <p>
            Cirrus Tours is a tour operator registered in Mongolia. We sell guided tours inside Mongolia, including Gobi, Altai
            and Khövsgöl journeys, and arrange trips abroad for travellers from Mongolia. These terms explain how this website and
            our booking-request process work. They should be read with the{' '}
            <Link to="/cancellation-policy">cancellation and refund policy</Link>.
          </p>
        </section>

        <section>
          <h2>Using this site</h2>
          <p>
            You may browse the site, use the trip planner and send a booking request for a listed tour or custom trip. Please give
            information that is accurate enough for us to contact you and plan safely. Do not misuse the site, interfere with its
            operation, attempt unauthorised access, submit harmful code, or use another person's details without permission. We may
            limit access when we reasonably believe the site is being abused.
          </p>
        </section>

        <section>
          <h2>Booking requests are not confirmed bookings</h2>
          <p>
            A form submission or trip-planner request is an enquiry, not an accepted booking. Our team will contact you to discuss
            availability, details and terms. Until we confirm the trip with you, there is no confirmed booking and we do not promise
            that a particular itinerary, guide, supplier or departure will remain available.
          </p>
          <p>
            We may track a request as new, contacted, confirmed or cancelled. A confirmed booking exists only after our staff tell
            you it is confirmed. The site does not currently take online card payments. The payment method, deposit terms and timing
            for your booking are <mark className="legal-tbd">[TBD: payment method and deposit terms]</mark> and will be provided
            before confirmation.
          </p>
        </section>

        <section>
          <h2>Prices and payment</h2>
          <p>
            Prices, inclusions, exclusions and availability will be discussed for your requested trip. The pricing and inclusions
            rules are <mark className="legal-tbd">[TBD: pricing and inclusions rules]</mark>. The price shown or quoted before
            confirmation may not be final until our staff confirm it in writing. The applicable payment schedule is{' '}
            <mark className="legal-tbd">[TBD: payment schedule]</mark>, and any accepted payment methods are{' '}
            <mark className="legal-tbd">[TBD: accepted payment methods]</mark>. Please check the confirmation message for the
            price and what it includes. If a third-party supplier's terms affect an item, we will explain that as part of the trip
            details.
          </p>
        </section>

        <section>
          <h2>Your responsibilities as a traveller</h2>
          <ul>
            <li>Check that your passport is valid and obtain any visa, entry permit or transit document you need.</li>
            <li>Give us accurate names, dates, traveller numbers, dietary information and allergies.</li>
            <li>Tell us about relevant health, mobility or fitness limits and choose activities that are suitable for you.</li>
            <li>Follow reasonable instructions from guides, respect local communities and obey applicable laws.</li>
            <li>Arrive on time with the documents, clothing, medication and equipment you need.</li>
          </ul>
          <p>
            Travel insurance is strongly recommended, including cover for medical care, evacuation, cancellation and personal
            belongings. You remain responsible for checking that your cover matches the route and activities you choose.
          </p>
        </section>

        <section>
          <h2>Changes by us</h2>
          <p>
            Mongolia's weather, roads and remote travel conditions can change quickly. We may need to adjust an itinerary, route,
            timing, accommodation or activity to protect travellers or keep a trip workable. We will explain material changes and
            discuss a reasonable alternative where possible. If a change means Cirrus Tours cancels the trip, the cancellation
            section below explains the available refund or alternative-date option.
          </p>
        </section>

        <section>
          <h2>Responsibility and events outside our control</h2>
          <p>
            We will use reasonable care to provide the services described in your confirmed booking. To the extent permitted by law,
            we are not responsible for loss that was not reasonably foreseeable, for a traveller's failure to follow these terms, or
            for the independent acts or omissions of a third party outside our control. Nothing here excludes responsibility that the
            law does not allow us to exclude.
          </p>
          <p>
            We are not in breach when an event outside our reasonable control prevents or seriously disrupts a trip. Examples can
            include severe weather, road closures, natural events, government action, border restrictions, strikes or supplier
            failure. We will communicate with affected travellers and look for a workable option.
          </p>
        </section>

        <section>
          <h2>Reviews and intellectual property</h2>
          <p>
            Customers may send a review with their name, a star rating and their text. Reviews are moderated and published only after staff approval; we
            may decline to publish a review that is unlawful, abusive, unrelated or misleading. Site names, text, images, video,
            design and other materials may belong to Cirrus Tours or their respective rights holders. Do not copy, adapt or use them
            commercially without permission, except where the law gives you that right.
          </p>
        </section>

        <section>
          <h2>Law and contact</h2>
          <p>
            These terms are governed by Mongolian law. Any court proceedings will be brought in{' '}
            <mark className="legal-tbd">[TBD: court location]</mark>, unless mandatory law requires another forum. If you
            have a question or need help with a booking request, email{' '}
            <mark className="legal-tbd">[TBD: contact email]</mark> or use the{' '}
            <Link to="/chat">Cirrus Tours chat</Link>.
          </p>
          <p>
            For cancellations, please follow the separate{' '}
            <Link to="/cancellation-policy">cancellation and refund policy</Link>. You can also review our{' '}
            <Link to="/privacy">privacy policy</Link>.
          </p>
        </section>
      </article>
    </Page>
  );
}

export function CancellationPage() {
  return (
    <Page title="Cancellation and refunds">
      <article className="shell legal-page">
        <LegalHeader title="Cancellation and refunds" />

        <section>
          <h2>How to cancel</h2>
          <p>
            Send your cancellation in writing to{' '}
            <mark className="legal-tbd">[TBD: contact email]</mark> or through the{' '}
            <Link to="/chat">Cirrus Tours chat</Link>. Include the traveller name and booking details so we can identify the
            request. The cancellation date is the date we receive your written message. A message sent through WhatsApp or
            Facebook Messenger is also subject to that service's availability and records; please ask us to confirm receipt.
          </p>
          <p>
            This page applies to a confirmed booking. A booking request marked new or contacted is not yet a confirmed booking, so
            there is no confirmed trip to cancel. If your confirmation message contains different cancellation terms for a specific
            supplier or trip, those terms will be identified in the confirmation.
          </p>
        </section>

        <section>
          <h2>Traveller cancellation refunds</h2>
          <p>
            The refund tier is determined by how many days remain before the confirmed departure date when we receive your written
            cancellation. The exact thresholds and percentages are shown below and will be completed before this policy is put into
            effect:
          </p>
          <div className="legal-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">When we receive the cancellation</th>
                  <th scope="col">Refund of the amount paid</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>More than <mark className="legal-tbd">[TBD: earliest cancellation threshold in days]</mark> days before departure</td>
                  <td><mark className="legal-tbd">[TBD: earliest cancellation refund percentage]</mark></td>
                </tr>
                <tr>
                  <td>From <mark className="legal-tbd">[TBD: second cancellation threshold in days]</mark> to <mark className="legal-tbd">[TBD: first cancellation threshold in days]</mark> days before departure</td>
                  <td><mark className="legal-tbd">[TBD: second cancellation refund percentage]</mark></td>
                </tr>
                <tr>
                  <td>From <mark className="legal-tbd">[TBD: third cancellation threshold in days]</mark> to <mark className="legal-tbd">[TBD: second cancellation threshold in days]</mark> days before departure</td>
                  <td><mark className="legal-tbd">[TBD: third cancellation refund percentage]</mark></td>
                </tr>
                <tr>
                  <td>Less than <mark className="legal-tbd">[TBD: third cancellation threshold in days]</mark> days before departure</td>
                  <td><mark className="legal-tbd">[TBD: final cancellation refund percentage]</mark></td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            No-shows and services you choose not to use are handled under{' '}
            <mark className="legal-tbd">[TBD: no-show and unused-service refund rule]</mark>. Please contact us as soon as a
            problem arises; leaving a trip without telling the guide may make it difficult to arrange safe transport or recover a
            service cost.
          </p>
        </section>

        <section>
          <h2>Cancellation by Cirrus Tours</h2>
          <p>
            We may cancel a confirmed trip when it cannot safely or reasonably operate, including because of severe weather, road
            conditions or another event outside our control. If Cirrus Tours cancels, we will offer either a full refund of amounts
            paid or an alternative departure date. We will contact you with the available choice and any practical next steps.
          </p>
        </section>

        <section>
          <h2>Changes to a booking</h2>
          <p>
            Ask us in writing before changing a traveller name, date, route or other confirmed detail. A date change is subject to
            availability and the date-change fee is{' '}
            <mark className="legal-tbd">[TBD: date change fee]</mark>. A change may also require us to re-confirm the itinerary
            and any supplier terms. We will tell you the updated price or conditions before applying the change.
          </p>
        </section>

        <section>
          <h2>Refund method and timing</h2>
          <p>
            Approved refunds are sent to the same payment method used for the booking. We will process the refund within{' '}
            <mark className="legal-tbd">[TBD: refund processing time in business days]</mark> business days after confirming the
            amount and receiving any information needed to process it. Your bank or payment provider may take additional time to
            show the funds.
          </p>
        </section>

        <section>
          <h2>Events outside our control and insurance</h2>
          <p>
            Weather, road closures, natural events, government restrictions, border changes, strikes and supplier disruption can
            affect a trip. We will communicate and try to find a safe alternative, but some costs or delays may be outside our
            control. Travel insurance is strongly recommended, including cancellation, medical, evacuation and interruption cover.
          </p>
          <p>
            For help, email <mark className="legal-tbd">[TBD: contact email]</mark> or use the{' '}
            <Link to="/chat">Cirrus Tours chat</Link>. The full booking terms are in the{' '}
            <Link to="/terms">terms and conditions</Link>, and our handling of personal data is explained in the{' '}
            <Link to="/privacy">privacy policy</Link>.
          </p>
        </section>
      </article>
    </Page>
  );
}
