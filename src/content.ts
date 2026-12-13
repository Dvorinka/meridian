import type { CountryRef, MajorityChallenge, OrbitChallenge, OriginChallenge, ScaleChallenge } from "./engine/types";

/** Seed content. v1 dataset - curated values with source + year. Replace with DB content in Phase 2/3. */

export const ORBIT: OrbitChallenge[] = [
  { id: "orbit-prague", mode: "orbit", name: "Prague, Czechia", coords: { lat: 50.0755, lng: 14.4378 }, continent: "Europe", difficulty: 1, view: "satellite", blurb: "Vltava river bend through a Central European capital." },
  { id: "orbit-giza", mode: "orbit", name: "Giza Plateau, Egypt", coords: { lat: 29.9792, lng: 31.1342 }, continent: "Africa", difficulty: 2, view: "satellite", blurb: "Desert edge west of a great river delta." },
  { id: "orbit-tokyo", mode: "orbit", name: "Tokyo, Japan", coords: { lat: 35.6762, lng: 139.6503 }, continent: "Asia", difficulty: 1, view: "night", blurb: "Dense coastal megacity lights." },
  { id: "orbit-nyc", mode: "orbit", name: "New York City, USA", coords: { lat: 40.7128, lng: -74.006 }, continent: "North America", difficulty: 1, view: "night", blurb: "Harbour grid on the Atlantic seaboard." },
  { id: "orbit-sydney", mode: "orbit", name: "Sydney, Australia", coords: { lat: -33.8688, lng: 151.2093 }, continent: "Oceania", difficulty: 2, view: "satellite", blurb: "Harbour city in the southern hemisphere." },
  { id: "orbit-rio", mode: "orbit", name: "Rio de Janeiro, Brazil", coords: { lat: -22.9068, lng: -43.1729 }, continent: "South America", difficulty: 2, view: "satellite", blurb: "Granite peaks meeting the Atlantic." },
  { id: "orbit-banff", mode: "orbit", name: "Banff, Canada", coords: { lat: 51.1784, lng: -115.5708 }, continent: "North America", difficulty: 3, view: "satellite", blurb: "Mountain town in a river valley." },
  { id: "orbit-marrakech", mode: "orbit", name: "Marrakech, Morocco", coords: { lat: 31.6295, lng: -7.9811 }, continent: "Africa", difficulty: 3, view: "satellite", blurb: "Reddish sprawl at the foot of high mountains." },
  { id: "orbit-reykjavik", mode: "orbit", name: "Reykjavik, Iceland", coords: { lat: 64.1466, lng: -21.9426 }, continent: "Europe", difficulty: 2, view: "satellite", blurb: "Northern harbour city, geothermal sprawl." },
  { id: "orbit-anchorage", mode: "orbit", name: "Anchorage, USA", coords: { lat: 61.2181, lng: -149.9003 }, continent: "North America", difficulty: 3, view: "street", blurb: "Subarctic port at the head of a glacial inlet." },
  { id: "orbit-dubai", mode: "orbit", name: "Dubai, UAE", coords: { lat: 25.2048, lng: 55.2708 }, continent: "Asia", difficulty: 1, view: "satellite", blurb: "Palm-shaped islands off a desert coast." },
  { id: "orbit-athens", mode: "orbit", name: "Athens, Greece", coords: { lat: 37.9838, lng: 23.7275 }, continent: "Europe", difficulty: 2, view: "street", blurb: "Ancient capital spreading from a rocky hill." },
];

export const COUNTRIES: CountryRef[] = [
  ["IT", "Italy", "Southern Europe", "Europe"], ["FR", "France", "Western Europe", "Europe"],
  ["DE", "Germany", "Western Europe", "Europe"], ["JP", "Japan", "East Asia", "Asia"],
  ["CN", "China", "East Asia", "Asia"], ["IN", "India", "South Asia", "Asia"],
  ["ET", "Ethiopia", "East Africa", "Africa"], ["MX", "Mexico", "North America", "North America"],
  ["BR", "Brazil", "South America", "South America"], ["US", "United States", "North America", "North America"],
  ["GB", "United Kingdom", "Northern Europe", "Europe"], ["NL", "Netherlands", "Western Europe", "Europe"],
  ["CH", "Switzerland", "Western Europe", "Europe"], ["ES", "Spain", "Southern Europe", "Europe"],
  ["TR", "Turkey", "Western Asia", "Asia"], ["EG", "Egypt", "North Africa", "Africa"],
  ["AU", "Australia", "Oceania", "Oceania"], ["CA", "Canada", "North America", "North America"],
  ["FI", "Finland", "Northern Europe", "Europe"], ["KR", "South Korea", "East Asia", "Asia"],
].map(([code, name, region, continent]) => ({ code: code!, name: name!, region: region!, continent: continent! }));

export const ORIGIN: OriginChallenge[] = [
  { id: "origin-parmesan", mode: "origin", subject: "Parmesan cheese", question: "Where does Parmesan cheese originate?", kind: "Historical production", exact: ["IT"], region: "Northern Italy", regions: ["Southern Europe"], continent: "Europe", continents: ["Europe"], explanation: "Parmigiano-Reggiano was first produced in the Parma-Reggio area of northern Italy in the Middle Ages." },
  { id: "origin-coffee", mode: "origin", subject: "Coffee (arabica)", question: "Where was coffee first domesticated?", kind: "Domestication", exact: ["ET"], region: "East Africa", regions: ["East Africa"], continent: "Africa", continents: ["Africa"], explanation: "Coffea arabica was domesticated in the Ethiopian highlands; drinking culture later spread via Yemen." },
  { id: "origin-sushi", mode: "origin", subject: "Sushi", question: "Where did sushi as a dish develop?", kind: "Historical invention", exact: ["JP"], region: "East Asia", regions: ["East Asia"], continent: "Asia", continents: ["Asia"], explanation: "Modern sushi developed in Japan; earlier preserved-fish preparations existed elsewhere in Asia." },
  { id: "origin-vanilla", mode: "origin", subject: "Vanilla", question: "Where does vanilla naturally originate?", kind: "Natural distribution", exact: ["MX"], region: "Mesoamerica", regions: ["North America"], continent: "North America", continents: ["North America", "South America"], explanation: "Vanilla planifolia is native to Mexico and Central America, cultivated by the Totonac people." },
  { id: "origin-paper", mode: "origin", subject: "Paper", question: "Where was paper invented?", kind: "Historical invention", exact: ["CN"], region: "East Asia", regions: ["East Asia"], continent: "Asia", continents: ["Asia"], explanation: "Papermaking is credited to Cai Lun, China, around 105 CE, from earlier fibre sheets." },
  { id: "origin-tulip", mode: "origin", subject: "Cultivated tulips", question: "Where were modern cultivated tulips first bred?", kind: "Historical production", exact: ["NL"], region: "Western Europe", regions: ["Western Europe"], continent: "Europe", continents: ["Europe"], explanation: "Wild tulips come from Central Asia; Dutch growers bred the famous garden varieties from the 1590s." },
  { id: "origin-chilli", mode: "origin", subject: "Chillies", question: "Where were chillies first domesticated?", kind: "Domestication", exact: ["MX", "BR"], region: "Americas", regions: ["North America", "South America"], continent: "Americas", continents: ["North America", "South America"], explanation: "Capsicum chillies were domesticated in the Americas - multiple species in Mexico and South America." },
  { id: "origin-waffle", mode: "origin", subject: "Waffles", question: "Where do waffles originate?", kind: "Historical invention", exact: ["NL", "DE"], region: "Low Countries / Germany", regions: ["Western Europe"], continent: "Europe", continents: ["Europe"], explanation: "Wafer irons appear in the Low Countries and Germany in the Middle Ages - a genuinely shared origin." },
];

export const SCALE: ScaleChallenge[] = [
  { id: "scale-japan-pop", mode: "scale", question: "What is the population of Japan?", unit: "people", category: "Population", answer: 124516650, year: 2024, source: "World Bank" },
  { id: "scale-iceland-life", mode: "scale", question: "Average life expectancy in Iceland at birth", unit: "years", category: "Population", answer: 82.7, year: 2023, source: "World Bank" },
  { id: "scale-nile", mode: "scale", question: "Length of the Nile river", unit: "km", category: "Nature", answer: 6650, year: 2020, source: "Encyclopaedia Britannica" },
  { id: "scale-prague", mode: "scale", question: "Population of Prague (city proper)", unit: "people", category: "Population", answer: 1384732, year: 2024, source: "Czech Statistical Office" },
  { id: "scale-finland-coffee", mode: "scale", question: "Coffee consumption per person in Finland", unit: "kg / year", category: "Everyday life", answer: 12, year: 2023, source: "ICO / national statistics" },
  { id: "scale-kr-speed", mode: "scale", question: "Median fixed broadband speed in South Korea", unit: "Mbit/s", category: "Technology", answer: 150, year: 2024, source: "Ookla Speedtest Global Index" },
  { id: "scale-everest", mode: "scale", question: "Height of Mount Everest above sea level", unit: "metres", category: "Nature", answer: 8849, year: 2020, source: "Nepal/China joint survey" },
  { id: "scale-germany-gdp", mode: "scale", question: "GDP of Germany (nominal)", unit: "USD billion", category: "Economy", answer: 4350, year: 2023, source: "World Bank" },
];

const A = (canonical: string, aliases: string[], share: number) => ({ canonical, aliases, share });
export const MAJORITY: MajorityChallenge[] = [
  { id: "maj-pizza", mode: "majority", prompt: "Name a country people associate with pizza.", variant: "majority", answers: [A("Italy", ["italy", "italia"], 0.58), A("USA", ["usa", "america", "united states"], 0.18), A("Japan", ["japan"], 0.03), A("Mexico", ["mexico"], 0.02)] },
  { id: "maj-sausage-rarity", mode: "majority", prompt: "Name a country famous for sausages.", variant: "rarity", answers: [A("Germany", ["germany", "deutschland"], 0.44), A("Poland", ["poland", "polska"], 0.07), A("Czechia", ["czechia", "czech republic", "cCzech"], 0.04), A("Austria", ["austria"], 0.03)] },
  { id: "maj-capital", mode: "majority", prompt: "Name a European capital.", variant: "majority", answers: [A("Paris", ["paris"], 0.31), A("London", ["london"], 0.24), A("Berlin", ["berlin"], 0.09), A("Prague", ["prague", "praha"], 0.06), A("Rome", ["rome", "roma"], 0.06)] },
  { id: "maj-dangerous", mode: "majority", prompt: "Name an animal people consider dangerous.", variant: "majority", answers: [A("Lion", ["lion"], 0.22), A("Shark", ["shark"], 0.18), A("Snake", ["snake"], 0.12), A("Crocodile", ["crocodile", "alligator"], 0.09), A("Hippo", ["hippopotamus", "hippo"], 0.03)] },
  { id: "maj-language", mode: "majority", prompt: "Name a programming language.", variant: "majority", answers: [A("Python", ["python"], 0.34), A("JavaScript", ["javascript", "js"], 0.22), A("Java", ["java"], 0.11), A("C++", ["c++", "cpp"], 0.05)] },
  { id: "maj-softdrink", mode: "majority", prompt: "Name a popular soft drink.", variant: "majority", answers: [A("Coca-Cola", ["coca cola", "coke"], 0.4), A("Pepsi", ["pepsi"], 0.16), A("Fanta", ["fanta"], 0.08), A("Sprite", ["sprite"], 0.07)] },
  { id: "maj-holiday-rarity", mode: "majority", prompt: "Name a popular holiday destination country.", variant: "rarity", answers: [A("Spain", ["spain"], 0.19), A("Italy", ["italy"], 0.15), A("France", ["france"], 0.13), A("Japan", ["japan"], 0.05), A("Portugal", ["portugal"], 0.05)] },
];
