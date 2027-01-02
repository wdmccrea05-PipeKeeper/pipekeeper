// Interface labels verified during release acceptance. Keep these available to
// keyboard, screen-reader and touch users in every supported locale.
const labels = {
  en: ['Open menu', 'Close menu', 'Report exported.', 'Story', 'View story card', 'Search pipes', 'Grid view', 'List view'],
  es: ['Abrir menú', 'Cerrar menú', 'Informe exportado.', 'Historia', 'Ver tarjeta de historia', 'Buscar pipas', 'Vista de cuadrícula', 'Vista de lista'],
  fr: ['Ouvrir le menu', 'Fermer le menu', 'Rapport exporté.', 'Histoire', 'Voir la carte de récit', 'Rechercher des pipes', 'Vue en grille', 'Vue en liste'],
  de: ['Menü öffnen', 'Menü schließen', 'Bericht exportiert.', 'Geschichte', 'Sammlungsgeschichte ansehen', 'Pfeifen suchen', 'Rasteransicht', 'Listenansicht'],
  it: ['Apri menu', 'Chiudi menu', 'Report esportato.', 'Storia', 'Visualizza scheda della storia', 'Cerca pipe', 'Vista a griglia', 'Vista elenco'],
  'pt-BR': ['Abrir menu', 'Fechar menu', 'Relatório exportado.', 'História', 'Ver cartão da história', 'Buscar cachimbos', 'Visualização em grade', 'Visualização em lista'],
  nl: ['Menu openen', 'Menu sluiten', 'Rapport geëxporteerd.', 'Verhaal', 'Verhaalkaart bekijken', 'Pijpen zoeken', 'Rasterweergave', 'Lijstweergave'],
  pl: ['Otwórz menu', 'Zamknij menu', 'Raport wyeksportowany.', 'Historia', 'Wyświetl kartę historii', 'Szukaj fajek', 'Widok siatki', 'Widok listy'],
  ja: ['メニューを開く', 'メニューを閉じる', 'レポートをエクスポートしました。', 'ストーリー', 'ストーリーカードを見る', 'パイプを検索', 'グリッド表示', 'リスト表示'],
  'zh-Hans': ['打开菜单', '关闭菜单', '报告已导出。', '故事', '查看故事卡片', '搜索烟斗', '网格视图', '列表视图'],
};
export const releaseInterfaceTranslations = Object.fromEntries(
  Object.entries(labels).map(([locale, [openMenu, closeMenu, exported, story, viewStoryCard, search, gridView, listView]]) => [locale, {
    nav: { openMenu, closeMenu },
    reporting: { exported },
    insights: { story, viewStoryCard },
    pipes: { search, gridView, listView },
  }]),
);
