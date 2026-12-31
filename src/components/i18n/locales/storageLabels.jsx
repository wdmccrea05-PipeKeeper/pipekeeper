const keys = ['description','labelType','locations','items','choose','limit','noChoices',
  'includeLocation','includeQuantity','recordedLocation','recordedQuantity','close','perRecord'];
const pack = values => ({ storageLabels: Object.fromEntries(keys.map((key, i) => [key, values[i]])) });
export const storageLabelTranslations = {
  en: pack([
    'Print labels for selected storage zones or individual collection records. Only selected names and optional recorded details appear in the local file. Keep the labels private.',
    'Label type','Location labels','Item labels','Choose labels','Select up to {count} labels per sheet.',
    'No recorded labels are available in this category.','Include recorded location or parent storage name',
    'Include recorded quantity (snapshot)','Recorded location','Recorded quantity','Close labels','One item label per record, not per individual unit.',
  ]),
  es: pack([
    'Imprime etiquetas de las zonas de almacenamiento o fichas de colección seleccionadas. El archivo local solo contiene los nombres elegidos y los datos registrados opcionales. Mantén las etiquetas privadas.',
    'Tipo de etiqueta','Etiquetas de ubicación','Etiquetas de artículos','Elegir etiquetas','Selecciona hasta {count} etiquetas por hoja.',
    'No hay etiquetas registradas disponibles en esta categoría.','Incluir la ubicación registrada o el nombre del almacenamiento principal',
    'Incluir la cantidad registrada (instantánea)','Ubicación registrada','Cantidad registrada','Cerrar etiquetas','Una etiqueta por ficha, no por unidad individual.',
  ]),
  fr: pack([
    'Imprimez les étiquettes des zones de rangement ou des fiches sélectionnées. Le fichier local contient uniquement les noms choisis et les données enregistrées facultatives. Gardez les étiquettes privées.',
    'Type d’étiquette','Étiquettes d’emplacement','Étiquettes d’objets','Choisir les étiquettes','Sélectionnez jusqu’à {count} étiquettes par feuille.',
    'Aucune étiquette enregistrée n’est disponible dans cette catégorie.','Inclure l’emplacement enregistré ou le nom du rangement principal',
    'Inclure la quantité enregistrée (instantané)','Emplacement enregistré','Quantité enregistrée','Fermer les étiquettes','Une étiquette par fiche, et non par unité.',
  ]),
  de: pack([
    'Drucken Sie Etiketten für ausgewählte Lagerbereiche oder Sammlungsdatensätze. Die lokale Datei enthält nur gewählte Namen und optionale gespeicherte Angaben. Halten Sie die Etiketten privat.',
    'Etikettentyp','Lagerortetiketten','Objektetiketten','Etiketten auswählen','Wählen Sie bis zu {count} Etiketten pro Blatt.',
    'Für diese Kategorie sind keine gespeicherten Etiketten verfügbar.','Gespeicherten Lagerort oder Namen des übergeordneten Lagerorts aufnehmen',
    'Gespeicherte Menge aufnehmen (Momentaufnahme)','Gespeicherter Lagerort','Gespeicherte Menge','Etiketten schließen','Ein Objektetikett pro Datensatz, nicht pro einzelner Einheit.',
  ]),
  it: pack([
    'Stampa le etichette delle zone di conservazione o delle schede selezionate. Il file locale contiene solo i nomi scelti e i dati registrati facoltativi. Mantieni private le etichette.',
    'Tipo di etichetta','Etichette delle posizioni','Etichette degli oggetti','Scegli etichette','Seleziona fino a {count} etichette per foglio.',
    'Non ci sono etichette registrate disponibili in questa categoria.','Includi la posizione registrata o il nome del contenitore principale',
    'Includi la quantità registrata (istantanea)','Posizione registrata','Quantità registrata','Chiudi etichette','Un’etichetta per scheda, non per singola unità.',
  ]),
  'pt-BR': pack([
    'Imprima etiquetas das zonas de armazenamento ou registros selecionados. O arquivo local contém apenas os nomes escolhidos e os dados registrados opcionais. Mantenha as etiquetas privadas.',
    'Tipo de etiqueta','Etiquetas de local','Etiquetas de itens','Escolher etiquetas','Selecione até {count} etiquetas por folha.',
    'Nenhuma etiqueta registrada está disponível nesta categoria.','Incluir o local registrado ou o nome do armazenamento principal',
    'Incluir a quantidade registrada (instantâneo)','Local registrado','Quantidade registrada','Fechar etiquetas','Uma etiqueta por registro, não por unidade individual.',
  ]),
  nl: pack([
    'Druk etiketten voor geselecteerde opslagzones of collectierecords af. Het lokale bestand bevat uitsluitend de gekozen namen en optionele vastgelegde gegevens. Houd de etiketten privé.',
    'Etikettype','Locatie-etiketten','Objectetiketten','Etiketten kiezen','Selecteer maximaal {count} etiketten per vel.',
    'Er zijn geen vastgelegde etiketten in deze categorie.','Vastgelegde locatie of bovenliggende opslagnaam opnemen',
    'Vastgelegde hoeveelheid opnemen (momentopname)','Vastgelegde locatie','Vastgelegde hoeveelheid','Etiketten sluiten','Eén objectetiket per record, niet per afzonderlijke eenheid.',
  ]),
  pl: pack([
    'Drukuj etykiety dla wybranych stref przechowywania lub rekordów kolekcji. Plik lokalny zawiera tylko wybrane nazwy i opcjonalne zapisane dane. Zachowaj etykiety dla siebie.',
    'Typ etykiety','Etykiety lokalizacji','Etykiety przedmiotów','Wybierz etykiety','Wybierz maksymalnie {count} etykiet na arkusz.',
    'W tej kategorii nie ma dostępnych zapisanych etykiet.','Uwzględnij zapisaną lokalizację lub nazwę nadrzędnego miejsca przechowywania',
    'Uwzględnij zapisaną ilość (stan chwilowy)','Zapisana lokalizacja','Zapisana ilość','Zamknij etykiety','Jedna etykieta na rekord, nie na pojedynczą sztukę.',
  ]),
  ja: pack([
    '選択した保管区画やコレクション記録のラベルを印刷します。ローカルファイルには選択した名前と任意の記録済み情報のみが含まれます。ラベルは非公開で保管してください。',
    'ラベルの種類','保管場所ラベル','アイテムラベル','ラベルを選択','1シートにつき最大{count}件を選択できます。',
    'このカテゴリには利用可能な記録済みラベルがありません。','記録済みの場所または親保管場所の名前を含める',
    '記録済みの数量を含める（現在の記録）','記録済みの場所','記録済みの数量','ラベルを閉じる','アイテムラベルは1点ごとではなく、1記録につき1枚です。',
  ]),
  'zh-Hans': pack([
    '为所选存储区域或收藏条目打印标签。本地文件仅包含所选名称及可选的已记录信息。请妥善保管标签。',
    '标签类型','位置标签','条目标签','选择标签','每张标签页最多选择 {count} 个标签。',
    '此类别没有可用的已记录标签。','包含已记录位置或上级存储区域名称',
    '包含已记录数量（当前记录）','已记录位置','已记录数量','关闭标签','每条记录打印一张条目标签，而不是每个实物一张。',
  ]),
};
