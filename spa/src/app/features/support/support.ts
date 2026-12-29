export type DonationCurrency = 'eur' | 'usd' | 'credits' | 'gold';

export interface PlayerName {
  readonly name: string;
  readonly classId?: number;
  readonly realm?: string;
  readonly mythicPlusProfile?: string;
}

export interface Donation {
  readonly names: readonly PlayerName[];
  readonly amount: number;
  readonly currency: DonationCurrency;
}

export type TestimonialSource = 'ingame' | 'discord' | 'stoat';

export interface Testimonial {
  readonly quote: string;
  readonly names: readonly PlayerName[];
  readonly from: TestimonialSource;
}

export const DONATIONS: readonly Donation[] = [
  {
    names: [
      { name: 'Etiiri', classId: 1, realm: 'tauri' },
      { name: 'Táncoslány', classId: 10, realm: 'tauri' },
      { name: 'Gailia', classId: 2, realm: 'tauri' }
    ],
    amount: 50,
    currency: 'eur'
  },
  {
    names: [{ name: 'Clouds' }, { name: 'Faenrin', classId: 6, realm: 'evermoon' }],
    amount: 150_000,
    currency: 'gold'
  },
  {
    names: [{ name: 'Vicapriest', classId: 5, realm: 'evermoon' }],
    amount: 50,
    currency: 'eur'
  },
  {
    names: [{ name: 'Ratillas', classId: 4, realm: 'evermoon' }],
    amount: 100_000,
    currency: 'gold'
  },
  {
    names: [{ name: 'Hellskream', classId: 1, realm: 'tauri' }],
    amount: 100_000,
    currency: 'gold'
  },
  {
    names: [{ name: 'Trelhy', classId: 4, realm: 'evermoon' }],
    amount: 5,
    currency: 'eur'
  },
  {
    names: [{ name: 'Zowy', classId: 1, realm: 'evermoon' }],
    amount: 250_000,
    currency: 'gold'
  }
];

export const TESTIMONIALS: readonly Testimonial[] = [
  {
    quote: 'I really admire the work you’ve put into this project. It’s one of the best community projects I’ve seen, and the way you treat people is truly special. Personally, your work is a big part of what keeps me playing. Climbing the Mythic+ ladders is one of the few things I still find exciting in modern WoW, and while I wish Tauri did more to support it, your efforts have helped keep M+ alive here. Thank you for everything you do.',
    names: [{ name: 'Fox' }],
    from: 'discord'
  },
  {
    quote: 'I wouldn\'t have thought that a so seamless and detailed implementation of a rio-like system - including an add-on - was possible in basically a couple of days on a private server. Cheers to you for making THE most important third-party contribution to the tauri realms, probably ever!',
    names: [
      { name: 'Etiiri', classId: 1, realm: 'tauri' },
      { name: 'Táncoslány', classId: 10, realm: 'tauri' },
      { name: 'Gailia', classId: 2, realm: 'tauri' }
    ],
    from: 'discord'
  },
  {
    quote: 'Our entire guild is going back to your website fairly often though and I often refer people there as well when they are asking questions.',
    names: [{ name: 'Cloud' }, { name: 'Faenrin', classId: 6, realm: 'evermoon' }],
    from: 'discord'
  },
  {
    quote: 'Fantastic work, man! Keep it up, the site and addon are both awesome!',
    names: [{ name: 'Vicapriest', classId: 5, realm: 'evermoon' }],
    from: 'discord'
  },
  {
    quote: 'amazing, the animations add a nice touch 🙂 encourages pushing other specs',
    names: [{ name: 'Nap', classId: 11, realm: 'evermoon' }],
    from: 'discord'
  },
  {
    quote: 'U did some OP dev job there, thanks for the contribution. The addon is even more amazing.',
    names: [{ name: 'Musadon' }],
    from: 'discord'
  },
  { quote: 'nice job, the addon works awesome!', names: [{ name: 'Zago' }], from: 'discord' },
  {
    quote: 'Thanks for setting up such a nice website!',
    names: [{ name: 'Ratillas', classId: 4, realm: 'evermoon' }],
    from: 'ingame'
  },
  {
    quote: 'Absolutely amazing work. you are making server better they should pay you something 😄 mounts etc at least',
    names: [{ name: 'Bragorn', classId: 1, realm: 'evermoon' }],
    from: 'stoat'
  },
  { quote: 'ridiculously good work', names: [{ name: 'hecker' }], from: 'stoat' },
  { quote: 'Ty Xyhop, god\'s work', names: [{ name: 'Tomir' }], from: 'stoat' },
  { quote: 'ngl Xyhop, this website you did is sick af', names: [{ name: 'Hutas' }], from: 'stoat' },
  {
    quote: 'thanks for ur efforts. 🫡',
    names: [{ name: 'Yoda', classId: 11, realm: 'evermoon', mythicPlusProfile: 'Yodadru' }],
    from: 'discord'
  },
  {
    quote: 'shit, that\'s dope, great work then!',
    names: [{ name: 'Shaterhand', classId: 2, realm: 'evermoon' }],
    from: 'discord'
  },
  {
    quote: 'This is a toast to the website that keeps us logging in everyday <3',
    names: [{ name: 'Zowy', classId: 1, realm: 'evermoon' }],
    from: 'ingame'
  }
];

const SOURCE_LABELS: Record<TestimonialSource, string> = {
  ingame: 'Ingame',
  discord: 'Discord',
  stoat: 'Stoat'
};

export function testimonialSourceLabel(from: TestimonialSource): string {
  return SOURCE_LABELS[from];
}

const QUOTE_COLUMNS = 6;

export function quoteSpans(quotes: readonly string[]): number[] {
  const spans = quotes.map(({ length }) => (length > 180 ? QUOTE_COLUMNS : length <= 30 ? 2 : 3));
  const filled: number[] = [];
  const lastInRow: number[] = [];

  spans.forEach((span, index) => {
    let row = filled.findIndex((columns) => columns + span <= QUOTE_COLUMNS);
    if (row < 0) {
      row = filled.push(0) - 1;
    }
    filled[row] += span;
    lastInRow[row] = index;
  });
  filled.forEach((columns, row) => {
    spans[lastInRow[row]] += QUOTE_COLUMNS - columns;
  });
  return spans;
}

export const CURRENCY_ICON_PATHS: Record<DonationCurrency, string> = {
  eur: 'M4 10h12M4 14h9M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2',
  usd: 'M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
  credits: 'M6 3h12l4 6-10 13L2 9ZM11 3 8 9l4 13 4-13-3-6M2 9h20',
  gold: 'M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0ZM18.1 10.4A6 6 0 1 1 10.3 18M7 6h1v4M16.7 13.9l.7.7-2.8 2.8'
};

export function formatDonation({ amount, currency }: Donation): string {
  if (currency === 'eur' || currency === 'usd') {
    const fractionDigits = Number.isInteger(amount) ? 0 : 2;
    const money = amount.toLocaleString('en-US', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits
    });
    return currency === 'eur' ? `${money}€` : `$${money}`;
  }

  const count = amount.toLocaleString('en-US');
  return currency === 'gold' ? `${count} Gold` : `${count} Tauri Credits`;
}
