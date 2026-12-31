// Verified catalog name lookup — all supported languages.
const pack = (matchHint, moreSources) => ({ catalogName: { matchHint, moreSources } });
export const catalogNameTranslations = {
  en: pack('Verified catalog matches. Select the model or edition you own.', 'Search more sources'),
  es: pack('Coincidencias verificadas del catálogo. Selecciona el modelo o la edición que tienes.', 'Consultar más fuentes'),
  fr: pack('Correspondances vérifiées du catalogue. Sélectionnez le modèle ou l’édition que vous possédez.', 'Consulter davantage de sources'),
  de: pack('Verifizierte Katalogtreffer. Wählen Sie das Modell oder die Ausgabe aus, die Sie besitzen.', 'Weitere Quellen durchsuchen'),
  it: pack('Corrispondenze verificate del catalogo. Seleziona il modello o l’edizione che possiedi.', 'Cerca in altre fonti'),
  'pt-BR': pack('Correspondências verificadas do catálogo. Selecione o modelo ou a edição que você possui.', 'Pesquisar em mais fontes'),
  nl: pack('Geverifieerde catalogusresultaten. Selecteer het model of de editie die u bezit.', 'Meer bronnen doorzoeken'),
  pl: pack('Zweryfikowane pozycje katalogu. Wybierz posiadany model lub wydanie.', 'Przeszukaj więcej źródeł'),
  ja: pack('確認済みのカタログ候補です。お持ちのモデルまたはエディションを選択してください。', '他の情報源も検索'),
  'zh-Hans': pack('已核实的目录匹配结果。请选择您拥有的型号或版本。', '搜索更多来源'),
};
