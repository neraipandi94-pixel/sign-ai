export const PAGE_TITLES = {
  landing: "Welcome",
  overview: "Overview",
  recognition: "Live recognition",
  learning: "Learning center",
  history: "Translation history",
  about: "About project",
  settings: "Settings",
};

export function getPageTitle(page) {
  return PAGE_TITLES[page] || PAGE_TITLES.overview;
}
