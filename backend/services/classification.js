const rules = {
  CIVIL: ['contract', 'debt', 'damages', 'negligence', 'dispute'],
  CRIMINAL: ['arrest', 'charge', 'police', 'bail', 'criminal'],
  FAMILY: ['divorce', 'custody', 'maintenance', 'adoption', 'marriage'],
  PROPERTY: ['property', 'lease', 'landlord', 'eviction', 'tenant', 'title deed'],
  CORPORATE: ['company', 'shareholder', 'merger', 'director', 'partnership'],
  EMPLOYMENT: ['employment', 'dismissal', 'salary', 'workplace', 'termination'],
  CONSUMER: ['refund', 'defective', 'warranty', 'purchase', 'consumer'],
  TAX: ['tax', 'income tax', 'sales tax', 'fbr', 'customs', 'tax notice'],
  CYBER_CRIME: ['cyber', 'hacked', 'hacking', 'fia', 'online harassment', 'blackmail', 'peca'],
  BANKING: ['bank', 'loan', 'cheque', 'mortgage', 'credit card', 'banking'],
  CONSTITUTIONAL: ['writ', 'constitutional', 'fundamental rights', 'constitution', 'petition'],
};

// Chosen by the client when no category fits. Never suggested automatically;
// the client names the area of law themselves.
const OTHER = 'OTHER';

function assess(input, now = Date.now(), keywordRules = rules) {
  const words = ' ' + [input.title, input.description, input.details].join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ';
  const ranks = Object.entries(keywordRules).map(([category, keywords]) => ({
    category, matches: keywords.filter((word) => words.includes(' ' + word + ' ')).length,
  })).sort((a, b) => b.matches - a.matches);
  const top = ranks[0];
  const days = input.importantDate ? (new Date(input.importantDate).getTime() - now) / 86400000 : Infinity;
  const immediate = ['arrest', 'eviction', 'hearing', 'injunction'].some((word) => words.includes(' ' + word + ' '));
  return {
    category: top?.matches ? top.category : 'CIVIL',
    confidence: !top?.matches || top.matches === ranks[1]?.matches ? 'LOW' : top.matches >= 3 ? 'HIGH' : 'MEDIUM',
    urgency: immediate || days <= 7 ? 'HIGH' : days <= 30 ? 'MEDIUM' : 'STANDARD',
  };
}

module.exports = { assess, categories: [...Object.keys(rules), OTHER], OTHER };
