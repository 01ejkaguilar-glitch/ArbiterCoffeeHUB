export type LegalTabId = 'loyalty' | 'privacy' | 'terms';

export type LegalTextPart =
  | string
  | { strong: string }
  | { em: string }
  | { code: string }
  | { link: { href: string; label: string; external?: boolean } };

export type LegalRichText = LegalTextPart[];

export interface LegalHighlight {
  value: string;
  label: string;
}

export interface LegalSection {
  id: string;
  title: string;
  callout?: LegalRichText;
  paragraphs?: LegalRichText[];
  bullets?: LegalRichText[];
  showContactBox?: boolean;
}

export interface LegalDoc {
  id: LegalTabId;
  tabLabel: string;
  path: '/loyalty-terms' | '/privacy-policy' | '/terms-of-service';
  fileName: 'loyalty-terms.html' | 'privacy-policy.html' | 'terms-of-service.html';
  eyebrow: string;
  title: string;
  heroSubtitle: string;
  description: string;
  effectiveDate: string;
  lastUpdated: string;
  highlights?: LegalHighlight[];
  sections: LegalSection[];
}

export const LEGAL_CONTACT = {
  businessName: 'Arbiter Coffee Shop',
  address: 'Bongabong, Oriental Mindoro 5211, Philippines',
  email: 'arbitercoffee.ph@gmail.com',
  phoneDisplay: '0977 278 8903',
  phoneHref: 'tel:+639772788903',
} as const;

const b = (strong: string): LegalTextPart => ({ strong });
const em = (text: string): LegalTextPart => ({ em: text });
const code = (text: string): LegalTextPart => ({ code: text });
const lnk = (href: string, label: string, external = false): LegalTextPart => ({
  link: { href, label, external },
});

export const LEGAL_DOCS: Record<LegalTabId, LegalDoc> = {
  loyalty: {
    id: 'loyalty',
    tabLabel: 'Loyalty Terms',
    path: '/loyalty-terms',
    fileName: 'loyalty-terms.html',
    eyebrow: 'Rewards Program',
    title: 'Loyalty Card Terms & Conditions',
    heroSubtitle:
      'Official rules for the Arbiter Coffee Shop 10-Stamp Physical and Digital Loyalty Card program.',
    description:
      'Official Terms and Conditions for the Arbiter Coffee Shop 10-Stamp Physical and Digital Loyalty Card.',
    effectiveDate: 'December 27, 2026',
    lastUpdated: 'December 27, 2026',
    highlights: [
      { value: '₱600 Minimum', label: '1 stamp per qualifying single receipt' },
      { value: '5th Stamp', label: '1 complimentary selected Starter' },
      { value: '10th Stamp', label: '1 complimentary Coffee of any choice' },
      { value: '6-Month Validity', label: 'Starts from date of 1st stamp' },
    ],
    sections: [
      {
        id: 'program-overview',
        title: '1. Program Overview',
        paragraphs: [
          [
            'The ',
            b('Arbiter Coffee Shop 10-Stamp Loyalty Card'),
            ' rewards loyal customers for dine-in and take-out purchases at our Bongabong, Oriental Mindoro branch and through our online ordering platform at ',
            lnk('https://arbitercoffeeshop.com', 'arbitercoffeeshop.com', true),
            '. These Terms & Conditions apply to both physical printed loyalty cards and digital loyalty cards inside your online account.',
          ],
        ],
      },
      {
        id: 'earning-stamps',
        title: '2. Earning Stamps & Qualifying Orders',
        bullets: [
          [
            'Earn ',
            b('1 stamp'),
            ' for every qualifying single-receipt transaction with a net total of at least ',
            b('₱600.00'),
            ' (after any applicable discounts, promos, or vouchers).',
          ],
          [
            b('Maximum 1 stamp per qualifying transaction:'),
            ' Orders exceeding ₱600 (for example, ₱1,200 or ₱1,800 on a single receipt) earn ',
            b('1 stamp'),
            ' per order. Splitting a single purchase solely to obtain multiple stamps is not permitted.',
          ],
          ['Multiple receipts cannot be combined to reach the ₱600 minimum threshold.'],
          [b('Eligible channels:'), ' Valid for ', b('dine-in'), ' and ', b('take-out'), ' orders only.'],
          [
            b('Delivery exclusion:'),
            ' This loyalty card is ',
            b('not applicable for delivery orders'),
            ', whether placed directly or through third-party couriers.',
          ],
          ['Stamps are issued only upon confirmed payment. Unpaid, pending, or failed transactions do not earn stamps.'],
        ],
      },
      {
        id: 'milestone-rewards',
        title: '3. Milestone Rewards & Redemption',
        bullets: [
          [
            b('5th Stamp Reward:'),
            ' ',
            b('1 complimentary selected Starter'),
            ' chosen from the store’s designated eligible starter list.',
          ],
          [
            b('10th Stamp Reward:'),
            ' ',
            b('1 complimentary Coffee of any choice'),
            ' (standard/regular single serving).',
          ],
          [
            b('When to claim:'),
            ' Rewards may be redeemed on the ',
            b('same visit'),
            ' that earns the 5th or 10th stamp, or on any later visit ',
            b('before the card expires'),
            '.',
          ],
          [
            'Optional paid add-ons (such as extra espresso shots, plant-based milk upgrades, syrups, or size upgrades where applicable) are charged separately unless stated otherwise in-store.',
          ],
          [
            'Complimentary rewards are ',
            b('not convertible to cash'),
            ', store credit, or change, and cannot be exchanged for non-designated items.',
          ],
          [
            'For ',
            b('physical cards'),
            ', the card must be presented and validated by a barista to redeem rewards; completed 10-stamp physical cards are surrendered upon claiming the 10th-stamp coffee.',
          ],
          [
            'For ',
            b('digital cards'),
            ', tap ',
            em('Claim Reward'),
            ' inside ',
            lnk('/account/rewards', 'Account → Loyalty Card'),
            ' or have our barista claim the reward via POS using your Card No. or QR code.',
          ],
        ],
      },
      {
        id: 'validity-rollover',
        title: '4. 6-Month Validity & Card Rollover',
        bullets: [
          ['Each loyalty card is valid for ', b('6 months'), ' starting from the date of the ', b('1st stamp'), '.'],
          [
            'For physical cards, staff will mark the date of the 1st stamp (or issue date) on the card for verification. For digital cards, the exact ',
            em('Valid until'),
            ' date is displayed automatically in your account.',
          ],
          ['Any unused stamps and unclaimed rewards on an expired card are automatically forfeited after the 6-month expiry date.'],
          [
            'Once a digital card reaches 10 stamps and rewards are claimed (or when a new qualifying order is placed after the 10th stamp), a fresh active card is issued automatically.',
          ],
        ],
      },
      {
        id: 'presentation-loss',
        title: '5. Card Presentation, Loss & Non-Transferability',
        bullets: [
          [
            b('Physical Cards:'),
            ' Physical cards are ',
            b('not replaceable'),
            ' if lost, stolen, damaged, or defaced. Our strict counter policy applies: ',
            b('NO card, NO stamp.'),
            ' Retroactive stamping without presenting the card at the time of purchase is not allowed.',
          ],
          [
            b('Digital Cards:'),
            ' For walk-in POS orders, present your QR code or ',
            code('ARB-XXXXX-XXXX'),
            ' Card Number before payment is finalized so the stamp can be credited to your account. Online dine-in and take-out orders placed while signed in are stamped automatically upon payment confirmation.',
          ],
          [
            'Cards are ',
            b('non-transferable'),
            ' and intended for a single cardholder. Stamps cannot be combined, merged, or transferred across multiple physical cards, digital accounts, or between a physical card and a digital card.',
          ],
        ],
      },
      {
        id: 'discounts-statutory',
        title: '6. Discounts, Promos & Senior Citizen / PWD Policy',
        bullets: [
          ['Loyalty rewards cannot be stacked or combined with other promotional discounts, bundles, or vouchers on the same complimentary item.'],
          [
            'In compliance with Philippine law (',
            b('RA 9994'),
            ', ',
            b('RA 10754'),
            ', and ',
            b('RA 7394'),
            '), Senior Citizens and Persons with Disabilities (PWD) may avail of their statutory 20% discount or the promotional reward—whichever gives the greater benefit—on applicable items. For earning stamps, the qualifying total is computed on the ',
            b('net amount paid'),
            ' after discount.',
          ],
        ],
      },
      {
        id: 'voids-fair-use',
        title: '7. Voided Orders, Refunds & Fair Use',
        bullets: [
          ['If a qualifying order is cancelled, voided, or refunded, the loyalty stamp earned from that order will be voided or automatically deducted from the card.'],
          ['Arbiter Coffee Shop reserves the right to audit transactions, void tampered or duplicated cards/stamps, and deny redemption in cases of suspected fraud, misuse, or violation of these Terms.'],
        ],
      },
      {
        id: 'program-changes',
        title: '8. Program Changes & Contact Information',
        paragraphs: [
          [
            'Arbiter Coffee Shop may update the eligible menu items, qualifying rules, or these Terms & Conditions with reasonable notice posted in-store and on this page. Continued participation in the loyalty program constitutes acceptance of the updated Terms.',
          ],
        ],
        showContactBox: true,
      },
    ],
  },

  privacy: {
    id: 'privacy',
    tabLabel: 'Privacy Policy',
    path: '/privacy-policy',
    fileName: 'privacy-policy.html',
    eyebrow: 'Legal & Data Protection',
    title: 'Privacy Policy',
    heroSubtitle:
      'How we collect, use, store, and protect customer and Google Sign-In data under the Philippine Data Privacy Act (RA 10173).',
    description:
      'Privacy Policy for Arbiter Coffee Shop describing how we collect, use, store, and protect customer and Google Sign-In data under the Philippine Data Privacy Act (RA 10173).',
    effectiveDate: 'December 26, 2026',
    lastUpdated: 'December 27, 2026',
    sections: [
      {
        id: 'overview',
        title: '1. Overview & Who We Are',
        paragraphs: [
          [
            b('Arbiter Coffee Shop'),
            ' (“we,” “our,” or “us”) operates the specialty coffee shop and online ordering application ',
            b('Arbiter Coffee Shop'),
            ' available at ',
            lnk('https://arbitercoffeeshop.com', 'https://arbitercoffeeshop.com', true),
            ' and its API at ',
            lnk('https://api.arbitercoffeeshop.com', 'https://api.arbitercoffeeshop.com', true),
            ', located in Bongabong, Oriental Mindoro 5211, Philippines.',
          ],
          [
            'This Privacy Policy applies to all customers, visitors, and staff who use the ',
            b('Arbiter Coffee Shop'),
            ' website, Progressive Web App (PWA), online ordering system, loyalty card program, or Google Sign-In. It explains in detail what personal data and Google user data we access, how we use, store, protect, retain, share, and delete that data in accordance with the ',
            b('Philippine Data Privacy Act of 2012 (Republic Act No. 10173)'),
            ' and the ',
            lnk(
              'https://developers.google.com/terms/api-services-user-data-policy',
              'Google API Services User Data Policy',
              true,
            ),
            '.',
          ],
        ],
      },
      {
        id: 'information-collected',
        title: '2. Information We Collect',
        paragraphs: [['Depending on how you use Arbiter Coffee Shop, we collect the following categories of information:']],
        bullets: [
          [
            b('Account & Authentication Data:'),
            ' When you create an account using email and password, we collect your full name, email address, securely hashed password, and optional mobile phone number.',
          ],
          [
            b('Google Sign-In Profile Data:'),
            ' When you choose “Sign in with Google,” we request basic OpenID Connect identity fields (',
            code('openid'),
            ', ',
            code('email'),
            ', and ',
            code('profile'),
            '): your ',
            b('full name'),
            ', ',
            b('verified email address'),
            ', ',
            b('Google account identifier (sub)'),
            ', and ',
            b('profile photo URL'),
            ' (',
            code('picture'),
            '). With your explicit consent on Google’s permission screen, we also request optional read-only Google People API profile fields to pre-fill your customer profile: ',
            b('birthday'),
            ' (',
            code('https://www.googleapis.com/auth/user.birthday.read'),
            ', for birthday rewards), ',
            b('phone number'),
            ' (',
            code('https://www.googleapis.com/auth/user.phonenumbers.read'),
            ', for order and delivery coordination), and ',
            b('address'),
            ' (',
            code('https://www.googleapis.com/auth/user.addresses.read'),
            ', to pre-fill delivery checkout). You may decline any optional permission on Google’s consent screen, and existing details you have already saved in Arbiter Coffee Shop are never overwritten. We do ',
            em('not'),
            ' access your Gmail messages, Google Contacts, Drive, or Calendar.',
          ],
          [
            b('Optional Customer Profile Details:'),
            ' You may voluntarily add or update your mobile number, birthday, delivery addresses, profile photo, and coffee taste preferences inside your account settings or during checkout.',
          ],
          [
            b('Order & Payment Metadata:'),
            ' Items ordered, customizations, order type (dine-in, take-out, or delivery), order status, loyalty points, and payment method/reference numbers (for example, GCash reference numbers). We do not store full payment card numbers on our servers.',
          ],
          [
            b('Device & Browser Push Notifications (Optional):'),
            ' If you explicitly enable browser push alerts, we store your browser’s Web Push subscription endpoint, public encryption keys (',
            code('p256dh'),
            ', ',
            code('auth'),
            '), and basic browser user-agent string solely to deliver order and account alerts.',
          ],
          [
            b('Contact & Inquiry Submissions:'),
            ' Information you submit via our Contact, Barista Training, Arbiter Express catering, or Feedback forms.',
          ],
          [
            b('Technical & Security Logs:'),
            ' IP address, browser type, request timestamps, and authentication audit events used for rate limiting, abuse prevention, and troubleshooting.',
          ],
        ],
      },
      {
        id: 'how-we-use',
        title: '3. How We Use Your Information',
        bullets: [
          ['To authenticate your account, manage sessions, and keep your account secure (including optional two-factor authentication).'],
          ['To process, prepare, and deliver dine-in, take-out, and delivery orders.'],
          ['To send transactional emails (such as password reset links, order updates, and inquiry confirmations) and optional browser push notifications you opted into.'],
          ['To administer customer favorites, order history, loyalty rewards, and product recommendations.'],
          ['To respond to customer inquiries, catering requests, training applications, and support requests.'],
          ['To prevent fraud, enforce rate limits, and maintain the reliability and security of our platform.'],
        ],
      },
      {
        id: 'google-limited-use',
        title: '4. Google User Data, Scopes & Limited Use Disclosure',
        callout: [
          b('Limited Use Commitment:'),
          ' Arbiter Coffee Shop’s use and transfer to any other app of information received from Google APIs will adhere strictly to the ',
          lnk(
            'https://developers.google.com/terms/api-services-user-data-policy',
            'Google API Services User Data Policy',
            true,
          ),
          ', including the Limited Use requirements.',
        ],
        paragraphs: [
          [
            'When you sign in to ',
            b('Arbiter Coffee Shop'),
            ' using Google Sign-In (OAuth 2.0 Authorization Code flow with PKCE ',
            code('S256'),
            '), our handling of Google user data is strictly scoped as follows:',
          ],
        ],
        bullets: [
          [
            b('Data Accessed (Exact OAuth Scopes):'),
            ' Required identity scopes: ',
            code('openid'),
            ', ',
            code('email'),
            ', and ',
            code('profile'),
            ' (full name, verified email address, Google account identifier ',
            code('sub'),
            ', and profile photo URL). Optional read-only Google People API scopes requested with explicit consent: ',
            code('https://www.googleapis.com/auth/user.birthday.read'),
            ' (birthday), ',
            code('https://www.googleapis.com/auth/user.phonenumbers.read'),
            ' (phone number), and ',
            code('https://www.googleapis.com/auth/user.addresses.read'),
            ' (street address). We do ',
            b('not'),
            ' request or access Gmail messages, Google Contacts, Google Drive, Google Calendar, Google Photos, or Google payment data.',
          ],
          [
            b('Data Usage:'),
            ' Identity fields authenticate your account and create or match your Arbiter Coffee Shop profile. Optional birthday, phone number, and address fields are used solely to pre-fill ',
            em('blank'),
            ' fields inside your Arbiter Coffee Shop customer profile for birthday rewards, order and delivery coordination, and faster checkout. You may decline any optional permission on Google’s consent screen and still sign in. Existing details saved directly in Arbiter Coffee Shop are never overwritten.',
          ],
          [
            b('No Persistent Google Token Storage:'),
            ' Arbiter Coffee Shop does ',
            b('not'),
            ' request offline access (',
            code('access_type=offline'),
            '), does ',
            b('not'),
            ' collect or store Google refresh tokens, and does ',
            b('not'),
            ' store Google access tokens in our database or logs. The short-lived authorization token is used once in server memory solely to verify your identity and read consented profile fields, then immediately discarded.',
          ],
          [
            b('Data Sharing & Transfers:'),
            ' We ',
            b('never sell'),
            ', rent, or trade Google user data to third parties or data brokers. We ',
            b('never use'),
            ' Google user data for targeted advertising, ad personalization, retargeting, creditworthiness evaluation, or training generalized AI/ML models. Google user data is transferred only to trusted infrastructure providers strictly necessary to host and run Arbiter Coffee Shop (such as Hostinger web/database hosting and our domain SMTP email provider), to comply with applicable law, or with your explicit user consent.',
          ],
          [
            b('Human Access Restrictions:'),
            ' Authorized Arbiter Coffee Shop personnel do not read Google user data except when strictly necessary to provide customer support requested by you, resolve order or account issues, investigate security or fraud incidents, or comply with applicable Philippine law.',
          ],
          [
            b('Data Storage & Protection:'),
            ' Profile fields copied from Google into your Arbiter Coffee Shop account are stored in our encrypted, access-controlled relational database hosted by Hostinger. All data in transit is protected by ',
            b('HTTPS/TLS'),
            ' with HSTS and strict Content Security Policy headers. Google ID tokens are verified cryptographically against Google’s official RS256 public keys (JWKS), and internal API access is restricted via role-based access control (RBAC) and expiring, revocable session tokens.',
          ],
          [
            b('Data Retention & Deletion:'),
            ' We retain Google-sourced profile fields only while your Arbiter Coffee Shop account remains active (and solely as long as necessary to fulfill orders, loyalty rewards, or legal recordkeeping obligations). You may remove optional fields (phone, birthday, address, avatar) at any time in ',
            b('Account → Profile'),
            ', revoke Google Sign-In access at ',
            lnk('https://myaccount.google.com/permissions', 'myaccount.google.com/permissions', true),
            ', or request full deletion of your account and Google user data by emailing ',
            lnk(`mailto:${LEGAL_CONTACT.email}`, LEGAL_CONTACT.email, true),
            '. Verified deletion requests are completed within ',
            b('15 business days'),
            ', revoking active sessions and deleting or anonymizing your Google account identifier, email, name, photo URL, birthday, phone number, and addresses (except records strictly required by Philippine tax or accounting laws).',
          ],
        ],
      },
      {
        id: 'cookies-storage',
        title: '5. Cookies, Local Storage & Service Workers',
        paragraphs: [
          [
            'Arbiter Coffee Shop uses essential browser storage (such as ',
            code('localStorage'),
            ' and Service Worker caches) to keep you signed in, remember guest cart items, save your notification bell sound preference, and support offline Progressive Web App (PWA) functionality. We do not run third-party advertising trackers.',
          ],
        ],
      },
      {
        id: 'data-sharing',
        title: '6. Data Sharing & Service Providers',
        paragraphs: [['We do not sell or rent your personal information. We share data only with trusted infrastructure providers needed to run Arbiter Coffee Shop:']],
        bullets: [
          [b('Web Hosting & Database Infrastructure:'), ' Hostinger, which hosts our website, API, and database securely.'],
          [b('Email Delivery:'), ' Our domain SMTP provider for transactional emails (password resets, order updates, and contact auto-replies).'],
          [b('Push Delivery Services:'), ' Standard browser push gateways (Google FCM, Apple APNs, Mozilla Autopush) solely when you opt in to browser push notifications.'],
          [b('Legal Requirements:'), ' When required to comply with Philippine law, court orders, or lawful government requests.'],
        ],
      },
      {
        id: 'security-retention',
        title: '7. Data Security & Retention',
        bullets: [
          ['All traffic between your browser, our frontend, and our API is encrypted using ', b('HTTPS/TLS'), ' with HSTS and strict Content Security Policy headers.'],
          ['Passwords are hashed using strong adaptive hashing (bcrypt); authentication tokens expire automatically and are revoked upon logout, password change, or account deactivation.'],
          ['Google ID tokens are cryptographically verified against Google’s official public signing keys (RS256 JWKS) before granting access.'],
          ['We retain account and order data only for as long as your account remains active, as needed to fulfill orders, or as required for accounting and legal compliance. Inactive or deleted accounts are deactivated and removed from active access.'],
        ],
      },
      {
        id: 'privacy-rights',
        title: '8. Account Deletion & Your Privacy Rights (RA 10173)',
        paragraphs: [['Under the ', b('Philippine Data Privacy Act of 2012 (RA 10173)'), ', you have the right to:']],
        bullets: [
          ['Be informed about how your personal data is collected and processed.'],
          ['Access and request a copy of your personal data stored by us.'],
          ['Correct or update inaccurate profile details directly in ', b('Account → Profile'), '.'],
          ['Object to processing, disable browser push alerts, or revoke Google Sign-In access at any time.'],
          [
            'Request erasure / account deletion by emailing us at ',
            lnk(`mailto:${LEGAL_CONTACT.email}`, LEGAL_CONTACT.email, true),
            ' (or using the deactivation option in your account settings). We will process verified deletion requests within 15 business days, except where retention is legally required (such as completed sales records).',
          ],
        ],
      },
      {
        id: 'children',
        title: '9. Children’s Privacy',
        paragraphs: [
          [
            'Arbiter Coffee Shop is not intended for children under 13 years of age. We do not knowingly collect personal information from children under 13. If you believe a child has submitted personal data to us, please contact us so we can remove it promptly.',
          ],
        ],
      },
      {
        id: 'changes',
        title: '10. Changes to This Policy',
        paragraphs: [
          [
            'We may update this Privacy Policy from time to time to reflect changes in our services or legal requirements. Updates will be posted on this page with a revised “Last Updated” date.',
          ],
        ],
      },
      {
        id: 'contact',
        title: '11. Contact Us & Privacy Complaints',
        paragraphs: [
          [
            'For questions about this Privacy Policy, Google user data handling, or to submit an access, correction, or deletion request under RA 10173, please contact our Data Protection representative below. You also have the right to lodge a complaint with the Philippine ',
            lnk('https://privacy.gov.ph', 'National Privacy Commission', true),
            '.',
          ],
        ],
        showContactBox: true,
      },
    ],
  },

  terms: {
    id: 'terms',
    tabLabel: 'Terms of Service',
    path: '/terms-of-service',
    fileName: 'terms-of-service.html',
    eyebrow: 'Terms & Conditions',
    title: 'Terms of Service',
    heroSubtitle:
      'Rules governing use of the Arbiter Coffee Shop website, mobile PWA, ordering platform, accounts, and Google Sign-In.',
    description:
      'Terms of Service governing use of the Arbiter Coffee Shop website, mobile PWA, ordering platform, accounts, and Google Sign-In.',
    effectiveDate: 'December 26, 2026',
    lastUpdated: 'December 26, 2026',
    sections: [
      {
        id: 'acceptance',
        title: '1. Acceptance of Terms',
        paragraphs: [
          [
            'By accessing or using the ',
            b('Arbiter Coffee Shop'),
            ' website, Progressive Web App (PWA), and online ordering platform at ',
            lnk('https://arbitercoffeeshop.com', 'https://arbitercoffeeshop.com', true),
            ', you agree to be bound by these Terms of Service and our ',
            lnk('/privacy-policy', 'Privacy Policy'),
            '. If you do not agree, please do not use the service.',
          ],
        ],
      },
      {
        id: 'accounts',
        title: '2. User Accounts & Google Sign-In',
        bullets: [
          ['You may create an account using your email address and password or by signing in with your Google account via Google Identity Services.'],
          ['You agree to provide accurate, current information and to keep your login credentials confidential.'],
          ['You are responsible for all activity occurring under your account. Notify us immediately if you suspect unauthorized access.'],
          ['We reserve the right to suspend or deactivate accounts that violate these Terms or pose a security risk.'],
        ],
      },
      {
        id: 'orders-pricing',
        title: '3. Orders, Pricing & Payments',
        bullets: [
          ['All prices are listed in Philippine Pesos (PHP / ₱) and are subject to change without prior notice. Final totals (including applicable delivery fees) are displayed before you confirm an order.'],
          ['Orders are subject to product availability and confirmation by our baristas or kitchen team.'],
          [
            'For cash or GCash payments, payment status remains ',
            em('pending'),
            ' until verified by our staff. Submitting fraudulent payment references may result in order cancellation and account suspension.',
          ],
        ],
      },
      {
        id: 'delivery-cancellations',
        title: '4. Delivery, Pick-Up & Cancellations',
        bullets: [
          ['Delivery is available within supported service areas in Bongabong, Oriental Mindoro, during operating hours (Tuesday–Sunday, 9:00 AM–9:00 PM; closed Mondays, unless otherwise announced).'],
          ['Please provide an accurate delivery address and reachable mobile number to prevent delivery delays.'],
          [
            'Cancellation requests may be submitted while an order is ',
            em('pending'),
            ' or ',
            em('confirmed'),
            '. Once preparation begins, cancellation may no longer be possible.',
          ],
        ],
      },
      {
        id: 'loyalty-rewards',
        title: '5. Loyalty Rewards & Promotions',
        paragraphs: [
          [
            'Participation in the Arbiter Coffee Shop 10-Stamp Loyalty Card program (physical and digital) is governed by our full ',
            lnk('/loyalty-terms', 'Loyalty Card Terms & Conditions'),
            '. Stamps and complimentary rewards have no cash value, are non-transferable, expire 6 months from the first stamp, apply to dine-in and take-out orders only (not delivery), and may be updated by Arbiter Coffee Shop with reasonable notice.',
          ],
        ],
      },
      {
        id: 'acceptable-use',
        title: '6. Acceptable Use',
        paragraphs: [['You agree not to:']],
        bullets: [
          ['Attempt to bypass authentication, rate limits, or security controls of the website or API.'],
          ['Submit false orders, spam contact/inquiry forms, or abusive content.'],
          ['Scrape, disrupt, reverse-engineer, or overload our servers or services.'],
        ],
      },
      {
        id: 'intellectual-property',
        title: '7. Intellectual Property',
        paragraphs: [
          [
            'The Arbiter Coffee Shop name, logo, menu photography, descriptions, branding, and software design are owned by Arbiter Coffee Shop and may not be copied or reused without written permission.',
          ],
        ],
      },
      {
        id: 'liability',
        title: '8. Disclaimer & Limitation of Liability',
        paragraphs: [
          [
            'Arbiter Coffee Shop is provided on an “as is” and “as available” basis. While we strive for accurate menus, availability, and timely service, we do not guarantee uninterrupted access or error-free operation. To the fullest extent permitted by law, Arbiter Coffee Shop is not liable for indirect or consequential damages arising from use of the platform.',
          ],
        ],
      },
      {
        id: 'governing-law',
        title: '9. Governing Law',
        paragraphs: [
          [
            'These Terms are governed by and construed in accordance with the laws of the ',
            b('Republic of the Philippines'),
            '. Any disputes shall be brought before the appropriate courts of Oriental Mindoro, Philippines.',
          ],
        ],
      },
      {
        id: 'changes-contact',
        title: '10. Changes & Contact Information',
        paragraphs: [
          ['We may update these Terms from time to time. Continued use of the service after updates constitutes acceptance of the revised Terms.'],
        ],
        showContactBox: true,
      },
    ],
  },
};

export const LEGAL_DOC_LIST: LegalDoc[] = [
  LEGAL_DOCS.loyalty,
  LEGAL_DOCS.privacy,
  LEGAL_DOCS.terms,
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderRichTextHtml(parts: LegalRichText): string {
  return parts
    .map((part) => {
      if (typeof part === 'string') return escapeHtml(part);
      if ('strong' in part) return `<strong>${escapeHtml(part.strong)}</strong>`;
      if ('em' in part) return `<em>${escapeHtml(part.em)}</em>`;
      if ('code' in part) return `<code>${escapeHtml(part.code)}</code>`;
      const rel = part.link.external ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${escapeHtml(part.link.href)}"${rel}>${escapeHtml(part.link.label)}</a>`;
    })
    .join('');
}

/** Semantic HTML fallback placed inside #root for crawlers and non-JS clients. */
export function renderLegalStaticHtml(doc: LegalDoc): string {
  const navLinks = LEGAL_DOC_LIST.map(
    (d) => `<a href="${d.path}">${escapeHtml(d.tabLabel)}</a>`,
  ).join(' · ');

  const highlightsHtml = doc.highlights
    ? `<div>${doc.highlights
        .map((h) => `<p><strong>${escapeHtml(h.value)}</strong> — ${escapeHtml(h.label)}</p>`)
        .join('')}</div>`
    : '';

  const sectionsHtml = doc.sections
    .map((s) => {
      const callout = s.callout ? `<blockquote><p>${renderRichTextHtml(s.callout)}</p></blockquote>` : '';
      const paras = (s.paragraphs ?? [])
        .map((p) => `<p>${renderRichTextHtml(p)}</p>`)
        .join('');
      const bullets = s.bullets
        ? `<ul>${s.bullets.map((li) => `<li>${renderRichTextHtml(li)}</li>`).join('')}</ul>`
        : '';
      const contact = s.showContactBox
        ? `<address><strong>${escapeHtml(LEGAL_CONTACT.businessName)}</strong><br/>${escapeHtml(LEGAL_CONTACT.address)}<br/>Email: <a href="mailto:${escapeHtml(LEGAL_CONTACT.email)}">${escapeHtml(LEGAL_CONTACT.email)}</a><br/>Phone: <a href="${LEGAL_CONTACT.phoneHref}">${escapeHtml(LEGAL_CONTACT.phoneDisplay)}</a></address>`
        : '';
      return `<section id="${escapeHtml(s.id)}"><h2>${escapeHtml(s.title)}</h2>${callout}${paras}${bullets}${contact}</section>`;
    })
    .join('');

  return `<main><nav aria-label="Legal navigation"><a href="/">Home</a> · ${navLinks}</nav><article><p>${escapeHtml(doc.eyebrow)}</p><h1>${escapeHtml(doc.title)}</h1><p>Effective Date: ${escapeHtml(doc.effectiveDate)} · Last Updated: ${escapeHtml(doc.lastUpdated)}</p>${highlightsHtml}${sectionsHtml}</article></main>`;
}
