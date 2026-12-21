// Official Indian government recruitment sources for the 12-hourly ingest (t488u). Akash Sync Agent.
// Each entry is a public listing page on an official domain. reach notes come from probes on 13 Dec 2026 (IST) from a non-Indian IP.
export interface IngestSource { id: string; name: string; group: string; url: string; org: string; state?: string; kind: 'links' | 'rss'; aggregator?: boolean }
export const SOURCES: IngestSource[] = [
  { id: 'upsc', name: 'UPSC recruitment advertisements', group: 'Central commissions', url: 'https://upsc.gov.in/recruitment/recruitment-advertisement', org: 'Union Public Service Commission', kind: 'links' },
  { id: 'ssc', name: 'SSC notice board', group: 'Central commissions', url: 'https://ssc.gov.in/home/notice-board', org: 'Staff Selection Commission', kind: 'links' },
  { id: 'ibps', name: 'IBPS', group: 'Central commissions', url: 'https://www.ibps.in/', org: 'Institute of Banking Personnel Selection', kind: 'links' },
  { id: 'rrb', name: 'RRB Chandigarh (all-RRB notices)', group: 'Central commissions', url: 'https://www.rrbcdg.gov.in/', org: 'Railway Recruitment Board', kind: 'links' },
  { id: 'nta', name: 'National Testing Agency', group: 'Central commissions', url: 'https://nta.ac.in/', org: 'National Testing Agency', kind: 'links' },
  { id: 'ncs', name: 'National Career Service', group: 'National & district', url: 'https://www.ncs.gov.in/', org: 'National Career Service', kind: 'links' },
  { id: 'empnews', name: 'Employment News (All Jobs)', group: 'National & district', url: 'https://employmentnews.gov.in/newemp/AllJobs.aspx?k=All', org: 'Employment News', kind: 'links' },
  { id: 's3-lucknow', name: 'District Court Lucknow (S3WaaS)', group: 'National & district', url: 'https://lucknow.dcourts.gov.in/notice-category/recruitments/', org: 'District Court Lucknow', state: 'Uttar Pradesh', kind: 'links' },
  { id: 's3-delhi', name: 'Delhi District Courts (S3WaaS)', group: 'National & district', url: 'https://delhi.dcourts.gov.in/notice-category/recruitments/', org: 'Delhi District Courts', state: 'Delhi', kind: 'links' },
  { id: 's3-patna', name: 'District Court Patna (S3WaaS)', group: 'National & district', url: 'https://patna.dcourts.gov.in/notice-category/recruitments/', org: 'District Court Patna', state: 'Bihar', kind: 'links' },
  { id: 's3-jaipur', name: 'District Court Jaipur (S3WaaS)', group: 'National & district', url: 'https://jaipur.dcourts.gov.in/notice-category/recruitments/', org: 'District Court Jaipur', state: 'Rajasthan', kind: 'links' },
  { id: 'dhc', name: 'Delhi High Court recruitment', group: 'Courts & law', url: 'https://delhihighcourt.nic.in/web/recruitment', org: 'High Court of Delhi', state: 'Delhi', kind: 'links' },
  { id: 'phhc', name: 'Punjab & Haryana High Court recruitment', group: 'Courts & law', url: 'https://highcourtchd.gov.in/?trs=rec', org: 'High Court of Punjab and Haryana', state: 'Chandigarh', kind: 'links' },
  { id: 'lawmin', name: 'Ministry of Law & Justice vacancies (Legal Affairs)', group: 'Courts & law', url: 'https://legalaffairs.gov.in/vacancies', org: 'Department of Legal Affairs', kind: 'links' },
  { id: 'ntpc', name: 'NTPC careers (Maharatna)', group: 'PSU', url: 'https://careers.ntpc.co.in/recruitment/', org: 'NTPC Limited', kind: 'links' },
  { id: 'ongc', name: 'ONGC recruitment notices (Maharatna)', group: 'PSU', url: 'https://ongcindia.com/web/eng/career/recruitment-notice', org: 'ONGC', kind: 'links' },
  { id: 'powergrid', name: 'POWERGRID job opportunities (Maharatna)', group: 'PSU', url: 'https://www.powergrid.in/job-opportunities', org: 'POWERGRID', kind: 'links' },
  { id: 'aiims', name: 'AIIMS New Delhi recruitment', group: 'Institutes', url: 'https://www.aiims.edu/index.php/en/notices/recruitment/aiims-recruitment', org: 'AIIMS New Delhi', state: 'Delhi', kind: 'links' },
  { id: 'iitd', name: 'IIT Delhi jobs', group: 'Institutes', url: 'https://home.iitd.ac.in/jobs-iitd/index.html', org: 'IIT Delhi', state: 'Delhi', kind: 'links' },
  { id: 'nitt', name: 'NIT Tiruchirappalli jobs', group: 'Institutes', url: 'https://nitt.edu/home/other/jobs/', org: 'NIT Tiruchirappalli', state: 'Tamil Nadu', kind: 'links' },
  { id: 'isro', name: 'ISRO opportunities', group: 'Institutes', url: 'https://www.isro.gov.in/ISRO_EN/ViewAllOpportunities.html', org: 'ISRO', kind: 'links' },
  { id: 'sarkarimap', name: 'SarkariMap RSS (aggregator, fallback only)', group: 'Fallback', url: 'https://sarkarimap.org/rss.xml', org: '', kind: 'rss', aggregator: true },
];
