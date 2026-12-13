/**
 * NCERT Class XII commerce study map. Chapter titles follow the NCERT textbook
 * catalogue; the short practice points are a study checklist, not copied book
 * text or a claim about RBSE exam inclusion. Always check the current RBSE
 * syllabus for examinable scope.
 */
export const ncertChapterMap: Record<string, { chapter: string; topics: string[] }[]> = {
  Accountancy: [
    { chapter: 'Partnership: Basic Concepts', topics: ['Partnership deed and provisions of the Partnership Act', 'Fixed and fluctuating capital accounts', 'Profit and loss appropriation account', 'Interest on capital, drawings and partner salary', 'Guarantee of profit and past adjustments'] },
    { chapter: 'Reconstitution: Change in Profit Sharing Ratio', topics: ['New and sacrificing ratios', 'Goodwill valuation methods', 'Goodwill treatment in accounts', 'Reserves and accumulated profits', 'Revaluation of assets and liabilities'] },
    { chapter: 'Reconstitution: Admission of a Partner', topics: ['New, sacrificing and gaining ratios', 'Goodwill adjustment on admission', 'Revaluation and reserve adjustments', 'Capital adjustment and balance sheet'] },
    { chapter: 'Reconstitution: Retirement and Death', topics: ['Gaining ratio and goodwill adjustment', 'Amount due to retiring partner', 'Executor account on death', 'Joint life policy and settlement'] },
    { chapter: 'Dissolution of a Partnership Firm', topics: ['Realisation account', 'Settlement of partner accounts', 'Unrecorded assets and liabilities', 'Insolvency and piecemeal distribution'] },
    { chapter: 'Accounting for Share Capital', topics: ['Issue of shares at par and premium', 'Oversubscription and pro-rata allotment', 'Calls in advance and arrears', 'Forfeiture and reissue of shares'] },
    { chapter: 'Issue and Redemption of Debentures', topics: ['Issue at par, premium or discount', 'Debenture interest and tax', 'Collateral security and debenture redemption', 'Entries for redemption'] },
    { chapter: 'Financial Statements of a Company', topics: ['Statement of profit and loss', 'Balance sheet format', 'Notes to accounts', 'Classification and presentation of items'] },
    { chapter: 'Analysis of Financial Statements', topics: ['Comparative statements', 'Common-size statements', 'Financial analysis and limitations', 'Cash flow statement: operating activities'] },
    { chapter: 'Accounting Ratios', topics: ['Liquidity ratios', 'Solvency ratios', 'Activity ratios', 'Profitability ratios and interpretation'] },
  ],
  'Business Studies': [
    { chapter: 'Nature and Significance of Management', topics: ['Objectives and importance of management', 'Management as art, science and profession', 'Levels and functions of management', 'Coordination'] },
    { chapter: 'Principles of Management', topics: ['Fayol’s principles', 'Taylor’s scientific management', 'Techniques of scientific management', 'Application of principles'] },
    { chapter: 'Business Environment', topics: ['Dimensions of business environment', 'Liberalisation, privatisation and globalisation', 'Impact of policy changes', 'Environmental scanning'] },
    { chapter: 'Planning', topics: ['Importance and limitations of planning', 'Planning process', 'Objectives, strategy and policy', 'Procedures, methods, rules and budgets'] },
    { chapter: 'Organising', topics: ['Organising process', 'Functional and divisional structures', 'Formal and informal organisation', 'Delegation and decentralisation'] },
    { chapter: 'Staffing', topics: ['Staffing process and human resource planning', 'Recruitment and selection', 'Training and development', 'Performance appraisal and compensation'] },
    { chapter: 'Directing', topics: ['Supervision and leadership', 'Motivation and incentive systems', 'Communication process and barriers', 'Leadership styles'] },
    { chapter: 'Controlling', topics: ['Control process', 'Standards and performance measurement', 'Management by exception', 'Relationship between planning and controlling'] },
    { chapter: 'Financial Management', topics: ['Financial decisions and objectives', 'Capital structure', 'Fixed and working capital', 'Factors affecting financing decisions'] },
    { chapter: 'Financial Markets', topics: ['Money market and capital market', 'Primary and secondary markets', 'Stock exchange functions', 'SEBI and investor protection'] },
    { chapter: 'Marketing Management', topics: ['Marketing concepts and functions', 'Product, price, place and promotion', 'Branding, packaging and labelling', 'Advertising and sales promotion'] },
    { chapter: 'Consumer Protection', topics: ['Consumer rights and responsibilities', 'Consumer redressal machinery', 'Consumer Protection Act framework', 'Role of consumer organisations'] },
  ],
  Economics: [
    { chapter: 'National Income and Related Aggregates', topics: ['Final and intermediate goods', 'GDP, GNP, NDP and NNP', 'Value added, income and expenditure methods', 'Real and nominal GDP'] },
    { chapter: 'Money and Banking', topics: ['Functions and supply of money', 'Commercial bank credit creation', 'Central bank functions', 'Monetary policy instruments'] },
    { chapter: 'Determination of Income and Employment', topics: ['Aggregate demand and components', 'Consumption and saving functions', 'Equilibrium income and multiplier', 'Excess and deficient demand'] },
    { chapter: 'Government Budget and the Economy', topics: ['Budget objectives and components', 'Revenue and capital receipts', 'Fiscal, revenue and primary deficits', 'Fiscal policy'] },
    { chapter: 'Balance of Payments', topics: ['Current and capital accounts', 'Foreign exchange rate', 'Demand and supply of foreign exchange', 'Fixed and flexible exchange rates'] },
    { chapter: 'Development Experience (1947–90) and Reforms since 1991', topics: ['Indian economy at independence', 'Economic planning and goals', 'Agriculture, industry and trade', 'Liberalisation, privatisation and globalisation'] },
    { chapter: 'Current Challenges facing the Indian Economy', topics: ['Human capital formation', 'Rural development and credit', 'Employment and informalisation', 'Environment and sustainable development'] },
    { chapter: 'India and its Neighbours: Comparative Development', topics: ['Development indicators', 'India, China and Pakistan comparison', 'Demographic and sectoral trends', 'Lessons from comparative experience'] },
  ],
  English: [
    { chapter: 'Flamingo · Prose', topics: ['The Last Lesson', 'Lost Spring', 'Deep Water', 'The Rattrap', 'Indigo', 'Poets and Pancakes', 'The Interview', 'Going Places'] },
    { chapter: 'Flamingo · Poetry', topics: ['My Mother at Sixty-Six', 'Keeping Quiet', 'A Thing of Beauty', 'A Roadside Stand', 'Aunt Jennifer’s Tigers'] },
    { chapter: 'Vistas · Supplementary Reader', topics: ['The Third Level', 'The Tiger King', 'Journey to the End of the Earth', 'The Enemy', 'On the Face of It', 'Memories of Childhood: The Cutting of My Long Hair', 'Memories of Childhood: We Too are Human Beings'] },
    { chapter: 'Reading and Writing Skills', topics: ['Unseen passage comprehension', 'Notice and invitation writing', 'Formal letters', 'Article and report writing'] },
  ],
  Hindi: [
    { chapter: 'आरोह भाग 2 · काव्य खंड', topics: ['आत्मपरिचय · एक गीत', 'पतंग', 'कविता के बहाने · बात सीधी थी पर', 'कैमरे में बंद अपाहिज', 'सहर्ष स्वीकारा है', 'उषा', 'बादल राग', 'कवितावली · लक्ष्मण-मूर्छा और राम का विलाप', 'रुबाइयाँ · ग़ज़ल', 'छोटा मेरा खेत · बगुलों के पंख'] },
    { chapter: 'आरोह भाग 2 · गद्य खंड', topics: ['भक्तिन', 'बाज़ार दर्शन', 'काले मेघा पानी दे', 'पहलवान की ढोलक', 'चार्ली चैप्लिन यानी हम सब', 'नमक', 'शिरीष के फूल', 'श्रम-विभाजन और जाति-प्रथा · मेरी कल्पना का आदर्श समाज'] },
    { chapter: 'वितान भाग 2', topics: ['सिल्वर वैडिंग', 'जूझ', 'अतीत में दबे पाँव', 'डायरी के पन्ने'] },
    { chapter: 'अभिव्यक्ति और माध्यम', topics: ['अप्रत्याशित विषय पर लेखन', 'पत्रकारीय लेखन', 'फीचर और आलेख', 'रचनात्मक लेखन और संपादन'] },
  ],
};

/** Official book/part groupings used to organize the existing study checklist. */
export const ncertBookStructure: Record<string, { book: string; chapters: string[] }[]> = {
  Accountancy: [
    { book: 'Part I · Not-for-Profit Organisation and Partnership Accounts', chapters: ['Partnership: Basic Concepts', 'Reconstitution: Change in Profit Sharing Ratio', 'Reconstitution: Admission of a Partner', 'Reconstitution: Retirement and Death', 'Dissolution of a Partnership Firm'] },
    { book: 'Part II · Company Accounts and Analysis of Financial Statements', chapters: ['Accounting for Share Capital', 'Issue and Redemption of Debentures', 'Financial Statements of a Company', 'Analysis of Financial Statements', 'Accounting Ratios'] },
  ],
  'Business Studies': [
    { book: 'Part I · Principles and Functions of Management', chapters: ['Nature and Significance of Management', 'Principles of Management', 'Business Environment', 'Planning', 'Organising', 'Staffing', 'Directing', 'Controlling'] },
    { book: 'Part II · Business Finance and Marketing', chapters: ['Financial Management', 'Financial Markets', 'Marketing Management', 'Consumer Protection'] },
  ],
  Economics: [
    { book: 'Introductory Macroeconomics', chapters: ['National Income and Related Aggregates', 'Money and Banking', 'Determination of Income and Employment', 'Government Budget and the Economy', 'Balance of Payments'] },
    { book: 'Indian Economic Development', chapters: ['Development Experience (1947–90) and Reforms since 1991', 'Current Challenges facing the Indian Economy', 'India and its Neighbours: Comparative Development'] },
  ],
  English: [
    { book: 'Flamingo · English Core', chapters: ['Flamingo · Prose', 'Flamingo · Poetry'] },
    { book: 'Vistas · Supplementary Reader', chapters: ['Vistas · Supplementary Reader'] },
    { book: 'Reading and Writing Skills', chapters: ['Reading and Writing Skills'] },
  ],
  Hindi: [
    { book: 'आरोह भाग 2 · हिंदी आधार', chapters: ['आरोह भाग 2 · काव्य खंड', 'आरोह भाग 2 · गद्य खंड'] },
    { book: 'वितान भाग 2 · हिंदी पूरक', chapters: ['वितान भाग 2'] },
    { book: 'अभिव्यक्ति और माध्यम', chapters: ['अभिव्यक्ति और माध्यम'] },
  ],
};

export const ncertBookLinks: Record<string, string> = {
  Accountancy: 'https://ncert.nic.in/textbook.php?leac1=1-4',
  'Business Studies': 'https://ncert.nic.in/textbook.php?lebs1=1-7',
  Economics: 'https://ncert.nic.in/textbook.php?leec1=ps-6',
  English: 'https://ncert.nic.in/textbook.php?lefl1=1-8',
  Hindi: 'https://ncert.nic.in/textbook.php?lhar1=12-18',
};
