import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

const mockBase44 = {
  entities: {
    Pipe: { filter: vi.fn(), create: vi.fn() },
    TobaccoBlend: { filter: vi.fn(), create: vi.fn() },
    Bottle: { filter: vi.fn(), create: vi.fn() },
    Cigar: { filter: vi.fn(), create: vi.fn() },
    Wine: { filter: vi.fn(), create: vi.fn() },
    HumidorLocation: { filter: vi.fn() },
  },
};

const mockScoped = {
  Pipe: { create: vi.fn() },
  TobaccoBlend: { create: vi.fn() },
};

vi.mock('@/api/base44Client', () => ({ base44: mockBase44 }));
vi.mock('@/components/api/scopedEntities', () => ({ scopedEntities: mockScoped }));

let parseCsvText;
let analyzeImportRows;
let executeImportRows;
let importDefinitions;
let inferImportMappings;

beforeAll(async () => {
  ({ parseCsvText } = await import('../csvImportUtils'));
  ({ analyzeImportRows, executeImportRows, importDefinitions, inferImportMappings } = await import('../importDefinitions'));
});

describe('bulk import system', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBase44.entities.Pipe.filter.mockResolvedValue([]);
    mockBase44.entities.TobaccoBlend.filter.mockResolvedValue([]);
    mockBase44.entities.Bottle.filter.mockResolvedValue([]);
    mockBase44.entities.Cigar.filter.mockResolvedValue([]);
    mockBase44.entities.Wine.filter.mockResolvedValue([]);
    mockBase44.entities.HumidorLocation.filter.mockResolvedValue([]);
    mockScoped.Pipe.create.mockResolvedValue({ id: 'p1' });
    mockScoped.TobaccoBlend.create.mockResolvedValue({ id: 'b1' });
    mockBase44.entities.Bottle.create.mockResolvedValue({ id: 'w1' });
    mockBase44.entities.Cigar.create.mockResolvedValue({ id: 'c1' });
  });

  test('parses quoted CSV and detects duplicate headers', () => {
    const parsed = parseCsvText('maker,maker,shape\n"Peterson, Ltd",Peterson,Billiard\n');
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].values[0]).toBe('Peterson, Ltd');
    expect(parsed.duplicateHeaders).toEqual(['maker']);
  });

  test('infers and names supported and unsupported column mappings for a saved batch', () => {
    const parsed = parseCsvText('maker,shape,custom_note\nPeterson,Billiard,Keep\n');
    expect(inferImportMappings(importDefinitions.pipekeeper_pipes, parsed.headers, parsed.rawHeaders)).toEqual([
      { source: 'maker', target: 'maker' },
      { source: 'shape', target: 'shape' },
      { source: 'custom_note', target: null },
    ]);
  });

  test('analyzes rows for pipes with warnings and errors', async () => {
    const definition = importDefinitions.pipekeeper_pipes;
    const parsed = parseCsvText('maker,shape,purchase_price,favorite\nPeterson,Billiard,120,yes\n,Billiard,abc,maybe\n');
    const analysis = await analyzeImportRows({
      definition,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      duplicateHeaders: parsed.duplicateHeaders,
      parseErrors: parsed.parseErrors,
      userEmail: 'user@example.com',
    });

    expect(analysis.totalRows).toBe(2);
    expect(analysis.counts.valid + analysis.counts.warning).toBe(1);
    expect(analysis.counts.error).toBe(1);
  });

  test('normalizes common tobacco taxonomy aliases during import', async () => {
    const definition = importDefinitions.pipekeeper_blends;
    const parsed = parseCsvText(
      'manufacturer,blend_name,blend_type,cut,strength,room_note,production_status,aging_potential\nTest Maker,Test Blend,Va/Per,ready-rubbed,Medium,Pleasant,Current Production,Good\n'
    );
    const analysis = await analyzeImportRows({
      definition,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      duplicateHeaders: parsed.duplicateHeaders,
      parseErrors: parsed.parseErrors,
      userEmail: 'user@example.com',
    });
    expect(analysis.rows[0].errors).toHaveLength(0);
    expect(analysis.rows[0].payload.blend_type).toBe('Virginia/Perique');
    expect(analysis.rows[0].payload.cut).toBe('Ready Rubbed');
  });

  test('accepts expanded commercial tobacco cut taxonomy', async () => {
    const definition = importDefinitions.pipekeeper_blends;
    for (const cut of ['Broad Cut', 'Coarse Cut', 'Cross Cut', 'Loose Cut', 'Roll Cake', 'Spun Cut', 'Coin/Medallion']) {
      const parsed = parseCsvText(`manufacturer,blend_name,cut\nTest Maker,Test Blend,${cut}\n`);
      const analysis = await analyzeImportRows({ definition, headers: parsed.headers, rawHeaders: parsed.rawHeaders, rows: parsed.rows, duplicateHeaders: parsed.duplicateHeaders, parseErrors: parsed.parseErrors, userEmail: 'user@example.com' });
      expect(analysis.rows[0].errors).toHaveLength(0);
    }
  });

  test('the default add-new-only mode skips detected duplicates', async () => {
    const definition = importDefinitions.whiskeykeeper_bottles;
    mockBase44.entities.Bottle.filter.mockResolvedValueOnce([
      { distillery: 'Lagavulin', name: '16 Year', bottle_size: '750ml', purchase_date: '2025-03-01' },
    ]);

    const parsed = parseCsvText(
      'brand,expression,distillery,bottle_size,acquisition_date,purchase_price\nLagavulin,16 Year,Lagavulin,750ml,2025-03-01,99\n'
    );
    const analysis = await analyzeImportRows({
      definition,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      duplicateHeaders: parsed.duplicateHeaders,
      parseErrors: parsed.parseErrors,
      userEmail: 'user@example.com',
    });

    expect(analysis.rows[0].duplicateState).toBe('existing');

    const result = await executeImportRows({
      definition,
      analyzedRows: analysis.rows,
      duplicateMode: 'create_only',
    });

    expect(result.imported).toBe(0);
    expect(result.skipped).toBe(1);
  });

  test('finds owned duplicate candidates on later pages', async () => {
    const records = Array.from({ length: 1001 }, (_, index) => ({
      id: `pipe-${index}`,
      created_by: 'user@example.com',
      maker: `Maker${index}`,
      name: `Maker${index} Billiard`,
      shape: 'Billiard',
    }));
    mockBase44.entities.Pipe.filter.mockImplementation(async (filter, _sort, limit, skip) => (
      records.filter((record) => record.created_by === filter.created_by).slice(skip, skip + limit)
    ));

    const parsed = parseCsvText('maker,shape\nMaker1000,Billiard\n');
    const analysis = await analyzeImportRows({
      definition: importDefinitions.pipekeeper_pipes,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      userEmail: 'user@example.com',
    });

    expect(analysis.rows[0].duplicateState).toBe('existing');
    expect(mockBase44.entities.Pipe.filter).toHaveBeenCalledWith(
      { created_by: 'user@example.com' },
      '-created_date',
      1000,
      1000
    );
  });

  test('shows existing and incoming values for conflicting duplicate fields', async () => {
    const definition = importDefinitions.pipekeeper_pipes;
    const parsed = parseCsvText('maker,shape,purchase_date,notes\nPeterson,Billiard,2025-01-15,Incoming note\n');
    const initial = await analyzeImportRows({
      definition,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      userEmail: 'user@example.com',
    });
    const existing = { id: 'existing-pipe', ...initial.rows[0].payload, notes: 'Saved note' };
    mockBase44.entities.Pipe.filter.mockResolvedValue([existing]);

    const refreshed = await analyzeImportRows({
      definition,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      userEmail: 'user@example.com',
    });

    expect(refreshed.rows[0].duplicateKind).toBe('conflict');
    expect(refreshed.rows[0].conflictingValues).toContainEqual({
      field: 'notes',
      existing: 'Saved note',
      incoming: 'Incoming note',
    });
    const result = await executeImportRows({
      definition,
      analyzedRows: refreshed.rows,
      userEmail: 'user@example.com',
    });
    expect(result).toMatchObject({ imported: 0, skipped: 1, failed: 0 });
    expect(mockScoped.Pipe.create).not.toHaveBeenCalled();
  });

  test('retry after a lost create response does not create a duplicate', async () => {
    const definition = importDefinitions.pipekeeper_pipes;
    const persisted = [];
    mockBase44.entities.Pipe.filter.mockImplementation(async (filter, _sort, limit, skip) => (
      persisted.filter((record) => record.created_by === filter.created_by).slice(skip, skip + limit)
    ));
    mockScoped.Pipe.create.mockImplementationOnce(async (payload) => {
      persisted.push({ id: 'created-before-timeout', ...payload });
      throw new Error('response lost');
    });
    const parsed = parseCsvText('maker,shape,purchase_date\nPeterson,Billiard,2025-01-15\n');
    const analysis = await analyzeImportRows({
      definition,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      userEmail: 'user@example.com',
    });

    const first = await executeImportRows({
      definition,
      analyzedRows: analysis.rows,
      userEmail: 'user@example.com',
    });
    const retry = await executeImportRows({
      definition,
      analyzedRows: analysis.rows,
      userEmail: 'user@example.com',
    });

    expect(first).toMatchObject({ imported: 0, skipped: 0, failed: 1 });
    expect(retry).toMatchObject({ imported: 0, skipped: 1, failed: 0 });
    expect(persisted).toHaveLength(1);
    expect(mockScoped.Pipe.create).toHaveBeenCalledTimes(1);
  });

  test('an invalid earlier row does not shadow an otherwise valid record', async () => {
    const parsed = parseCsvText('maker,shape,purchase_price\nPeterson,Billiard,bad\nPeterson,Billiard,120\n');
    const definition = importDefinitions.pipekeeper_pipes;
    const analysis = await analyzeImportRows({ ...parsed, definition, userEmail: 'user@example.com' });
    expect(analysis.rows[0].status).toBe('error');
    expect(analysis.rows[1].duplicateState).toBe('none');
    const result = await executeImportRows({ definition, analyzedRows: analysis.rows, userEmail: 'user@example.com' });
    expect(result).toMatchObject({ imported: 1, skipped: 1, failed: 0 });
    expect(mockScoped.Pipe.create).toHaveBeenCalledTimes(1);
  });

  test('distinguishes repeated rows from changing quantities in the same CSV, with no merging', async () => {
    const definition = importDefinitions.whiskeykeeper_bottles;
    const parsed = parseCsvText('brand,expression,bottle_count\nMaker,Expression,1\nMaker,Expression,1\nMaker,Expression,3\n');
    const analysis = await analyzeImportRows({ ...parsed, definition, userEmail: 'user@example.com' });
    expect(analysis.rows.map((row) => row.duplicateKind)).toEqual([null, 'in_file', 'conflict']);
    expect(analysis.rows[2]).toMatchObject({
      duplicateState: 'batch',
      relatedRowNumber: 2,
      conflictingValues: [{ field: 'bottle_count', existing: 1, incoming: 3 }],
    });
    const result = await executeImportRows({ definition, analyzedRows: analysis.rows, userEmail: 'user@example.com' });
    expect(result).toMatchObject({ imported: 1, skipped: 2, failed: 0 });
    expect(mockBase44.entities.Bottle.create).toHaveBeenCalledWith(expect.objectContaining({ bottle_count: 1 }));
    expect(mockBase44.entities.Bottle.create).toHaveBeenCalledTimes(1);
  });

  test('chooses an exact owned match across multiple same-identity records', async () => {
    const definition = importDefinitions.pipekeeper_pipes;
    const parsed = parseCsvText('maker,shape,notes\nPeterson,Billiard,Exact note\n');
    const initial = await analyzeImportRows({ ...parsed, definition, userEmail: 'user@example.com' });
    const exact = initial.rows[0].payload;
    mockBase44.entities.Pipe.filter.mockResolvedValue([
      { id: 'exact', ...exact },
      { id: 'conflict', ...exact, notes: 'Different note' },
    ]);
    const reviewed = await analyzeImportRows({ ...parsed, definition, userEmail: 'user@example.com' });
    expect(reviewed.rows[0]).toMatchObject({ duplicateState: 'existing', duplicateKind: 'exact', conflictingValues: [] });
    expect(reviewed.rows[0].warnings.join(' ')).toContain('2 matching saved records');
  });

  test.each([
    ['pipekeeper_pipes', 'maker,shape,shape_code\nMaker,Billiard,320KS\nMaker,Billiard,320EX\n'],
    ['pipekeeper_blends', 'manufacturer,blend_name,package_type,package_size,quantity\nMaker,Blend,tin,2,1\nMaker,Blend,tin,4,1\n'],
    ['whiskeykeeper_bottles', 'brand,expression,bottle_size,abv\nMaker,Expression,750ml,43\nMaker,Expression,750ml,46\n'],
    ['cigarkeeper_cigars', 'brand,line,vitola,package_type,cigars_per_package,current_quantity\nMaker,Line,Vitola,box,10,1\nMaker,Line,Vitola,box,20,1\n'],
    ['winekeeper_wines', 'producer,name,vintage,bottle_size\nMaker,Wine,2022,750ml\nMaker,Wine,2022,1.5L\n'],
  ])('preserves documented variants during preview and execution in %s', async (definitionId, csv) => {
    const definition = importDefinitions[definitionId];
    const parsed = parseCsvText(csv);
    // Use the definition's real parser and duplicate keys while recording writes
    // locally for all five modules, including wine (which normally uses Base44).
    const persisted = [];
    const variantDefinition = {
      ...definition,
      listForUser: async () => persisted,
      create: async (payload) => { persisted.push(payload); },
    };
    const analysis = await analyzeImportRows({ ...parsed, definition: variantDefinition, userEmail: 'user@example.com' });
    expect(analysis.rows.map((row) => row.duplicateState)).toEqual(['none', 'none']);
    expect(analysis.rows.map((row) => row.errors)).toEqual([[], []]);
    expect(analysis.rows[1].warnings.join(' ')).toContain('documented variant differs');
    const first = await executeImportRows({ definition: variantDefinition, analyzedRows: analysis.rows, userEmail: 'user@example.com' });
    expect(first).toMatchObject({ imported: 2, skipped: 0, failed: 0 });
    expect(persisted).toHaveLength(2);
    const repeated = await analyzeImportRows({ ...parsed, definition: variantDefinition, userEmail: 'user@example.com' });
    expect(repeated.rows.map((row) => row.duplicateState)).toEqual(['existing', 'existing']);
    const retry = await executeImportRows({ definition: variantDefinition, analyzedRows: analysis.rows, userEmail: 'user@example.com' });
    expect(retry).toMatchObject({ imported: 0, skipped: 2, failed: 0 });
  });

  test('does not treat missing or differently formatted wine sizes as new variants', async () => {
    const definition = importDefinitions.winekeeper_wines;
    const parsed = parseCsvText('producer,name,vintage,bottle_size\nMaker,Wine,2022,750ml\nMaker,Wine,2022,0.75 L\nMaker,Wine,2022,\n');
    const analysis = await analyzeImportRows({ ...parsed, definition, userEmail: 'user@example.com' });
    expect(analysis.rows.map((row) => row.duplicateState)).toEqual(['none', 'batch', 'batch']);
  });

  test('resolves humidor by exact name for cigar imports', async () => {
    const definition = importDefinitions.cigarkeeper_cigars;
    mockBase44.entities.HumidorLocation.filter.mockResolvedValueOnce([
      { id: 'hum-1', name: 'Main Humidor' },
    ]);

    const parsed = parseCsvText(
      'brand,line,vitola,package_type,cigars_per_package,current_quantity,purchase_date,humidor_name\nOliva,Serie V,Robusto,box,20,1,2025-02-20,Main Humidor\n'
    );
    const analysis = await analyzeImportRows({
      definition,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      duplicateHeaders: parsed.duplicateHeaders,
      parseErrors: parsed.parseErrors,
      userEmail: 'user@example.com',
    });

    expect(analysis.rows[0].payload.humidor_id).toBe('hum-1');
  });

  test('supports legacy alias headers across import types', async () => {
    const whiskeyDefinition = importDefinitions.whiskeykeeper_bottles;
    const whiskeyParsed = parseCsvText(
      'brand,name,bottle size,purchase date,purchase price,vendor,qty\nLagavulin,16 Year,750ml,2025-03-01,99.99,Retail store,1\n'
    );
    const whiskeyAnalysis = await analyzeImportRows({
      definition: whiskeyDefinition,
      headers: whiskeyParsed.headers,
      rawHeaders: whiskeyParsed.rawHeaders,
      rows: whiskeyParsed.rows,
      duplicateHeaders: whiskeyParsed.duplicateHeaders,
      parseErrors: whiskeyParsed.parseErrors,
      userEmail: 'user@example.com',
    });

    expect(whiskeyAnalysis.rows[0].status).not.toBe('error');
    expect(whiskeyAnalysis.rows[0].payload.name).toBe('16 Year');
    expect(whiskeyAnalysis.rows[0].payload.purchase_date).toBe('2025-03-01');
    expect(whiskeyAnalysis.rows[0].payload.purchase_location).toBe('Retail store');

    const blendDefinition = importDefinitions.pipekeeper_blends;
    const blendParsed = parseCsvText(
      'blender,name,blend type,package type,qty,purchase date,purchase price\nCornell & Diehl,Autumn Evening,Aromatic,tin,4,2025-02-10,14.99\n'
    );
    const blendAnalysis = await analyzeImportRows({
      definition: blendDefinition,
      headers: blendParsed.headers,
      rawHeaders: blendParsed.rawHeaders,
      rows: blendParsed.rows,
      duplicateHeaders: blendParsed.duplicateHeaders,
      parseErrors: blendParsed.parseErrors,
      userEmail: 'user@example.com',
    });

    expect(blendAnalysis.rows[0].status).not.toBe('error');
    expect(blendAnalysis.rows[0].payload.name).toBe('Autumn Evening');

    const cigarDefinition = importDefinitions.cigarkeeper_cigars;
    const cigarParsed = parseCsvText(
      'brand,line,unit type,quantity,cigars per package,purchase date,purchase price,body,strength,production status\nOliva,Serie V,box,1,20,2025-02-20,145,medium-full,medium-full,regular production\n'
    );
    const cigarAnalysis = await analyzeImportRows({
      definition: cigarDefinition,
      headers: cigarParsed.headers,
      rawHeaders: cigarParsed.rawHeaders,
      rows: cigarParsed.rows,
      duplicateHeaders: cigarParsed.duplicateHeaders,
      parseErrors: cigarParsed.parseErrors,
      userEmail: 'user@example.com',
    });

    expect(cigarAnalysis.rows[0].status).not.toBe('error');
    expect(cigarAnalysis.rows[0].payload.unit_type).toBe('box');
    expect(cigarAnalysis.rows[0].payload.quantity).toBe(1);
  });

  test('allows cigar rows with brand + vitola when line is missing', async () => {
    const definition = importDefinitions.cigarkeeper_cigars;
    const parsed = parseCsvText(
      'brand,vitola,package_type,cigars_per_package,current_quantity,purchase_date,purchase_price,body,strength,production_status\nOliva,Robusto,box,20,1,2025-02-20,145,medium_full,medium_full,regular_production\n'
    );

    const analysis = await analyzeImportRows({
      definition,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      duplicateHeaders: parsed.duplicateHeaders,
      parseErrors: parsed.parseErrors,
      userEmail: 'user@example.com',
    });

    expect(analysis.rows[0].errors).toHaveLength(0);
    expect(analysis.rows[0].payload.vitola).toBe('Robusto');
  });

  test('maps advanced cigar valuation import columns', async () => {
    const definition = importDefinitions.cigarkeeper_cigars;
    const parsed = parseCsvText(
      'brand,line,vitola,package_type,cigars_per_package,current_quantity,purchase_date,purchase_price,estimated_unit_value,estimated_total_value,replacement_cost_estimate,valuation_source,valuation_confidence,valuation_updated_at,manual_valuation_enabled,manual_valuation_override,market_estimated_unit_value,market_estimated_total_value,market_valuation_source,market_valuation_confidence,market_valuation_updated_at,market_comparable_count\nOliva,Serie V,Robusto,box,20,1,2025-02-20,145,11.5,230,240,Retail listings,medium,2026-04-15,yes,12.0,10.8,216,Comparable listings,medium,2026-04-20,5\n'
    );

    const analysis = await analyzeImportRows({
      definition,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      duplicateHeaders: parsed.duplicateHeaders,
      parseErrors: parsed.parseErrors,
      userEmail: 'user@example.com',
    });

    expect(analysis.rows[0].errors).toHaveLength(0);
    expect(analysis.rows[0].payload.estimated_unit_value).toBe(11.5);
    expect(analysis.rows[0].payload.manual_valuation_enabled).toBe(true);
    expect(analysis.rows[0].payload.market_estimated_total_value).toBe(216);
    expect(analysis.rows[0].payload.market_valuation_confidence).toBe('medium');
  });

  test('blocks cigar rows that omit both line and vitola', async () => {
    const definition = importDefinitions.cigarkeeper_cigars;
    const parsed = parseCsvText(
      'brand,package_type,cigars_per_package,current_quantity,purchase_date,purchase_price,body,strength,production_status\nOliva,box,20,1,2025-02-20,145,medium_full,medium_full,regular_production\n'
    );

    const analysis = await analyzeImportRows({
      definition,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      duplicateHeaders: parsed.duplicateHeaders,
      parseErrors: parsed.parseErrors,
      userEmail: 'user@example.com',
    });

    expect(analysis.rows[0].status).toBe('error');
    expect(analysis.rows[0].errors).toContain('line or vitola is required');
  });

  test('imports happy-path rows for all four supported live import types', async () => {
    const fixtures = [
      {
        def: importDefinitions.pipekeeper_pipes,
        csv: 'maker,shape,purchase_date,purchase_price\nPeterson,Billiard,2025-01-15,120\n',
        createSpy: mockScoped.Pipe.create,
      },
      {
        def: importDefinitions.pipekeeper_blends,
        csv: 'manufacturer,blend_name,package_type,quantity,purchase_date,purchase_price\nCornell & Diehl,Autumn Evening,tin,2,2025-02-10,14.99\n',
        createSpy: mockScoped.TobaccoBlend.create,
      },
      {
        def: importDefinitions.whiskeykeeper_bottles,
        csv: 'brand,expression,distillery,bottle_size,acquisition_date,purchase_price\nLagavulin,16 Year,Lagavulin,750ml,2025-03-01,99\n',
        createSpy: mockBase44.entities.Bottle.create,
      },
      {
        def: importDefinitions.cigarkeeper_cigars,
        csv: 'brand,line,vitola,package_type,cigars_per_package,current_quantity,purchase_date,purchase_price,body,strength,production_status\nOliva,Serie V,Robusto,box,20,1,2025-02-20,145,medium_full,medium_full,regular_production\n',
        createSpy: mockBase44.entities.Cigar.create,
      },
    ];

    for (const { def, csv, createSpy } of fixtures) {
      const parsed = parseCsvText(csv);
      const analysis = await analyzeImportRows({
        definition: def,
        headers: parsed.headers,
        rawHeaders: parsed.rawHeaders,
        rows: parsed.rows,
        duplicateHeaders: parsed.duplicateHeaders,
        parseErrors: parsed.parseErrors,
        userEmail: 'user@example.com',
      });
      const result = await executeImportRows({
        definition: def,
        analyzedRows: analysis.rows,
        duplicateMode: 'create_only',
      });

      expect(result.failed).toBe(0);
      expect(result.imported).toBe(1);
      expect(createSpy).toHaveBeenCalled();
    }
  });

  test('mixed import analysis separates valid, warning, and blocked rows', async () => {
    const definition = importDefinitions.pipekeeper_pipes;
    mockBase44.entities.Pipe.filter.mockResolvedValueOnce([
      {
        maker: 'Peterson',
        name: 'Peterson Billiard',
        shape: 'Billiard',
        finish: 'Smooth',
        purchase_date: '2025-01-15',
      },
    ]);

    const parsed = parseCsvText(
      'maker,shape,purchase_date,purchase_price,favorite\nPeterson,Billiard,2025-01-15,120,yes\nSavinelli,Author,2025-01-16,95,\n,Billiard,2025-01-17,not-a-number,yes\n'
    );
    const analysis = await analyzeImportRows({
      definition,
      headers: parsed.headers,
      rawHeaders: parsed.rawHeaders,
      rows: parsed.rows,
      duplicateHeaders: parsed.duplicateHeaders,
      parseErrors: parsed.parseErrors,
      userEmail: 'user@example.com',
    });

    expect(analysis.totalRows).toBe(3);
    expect(analysis.counts.warning).toBeGreaterThan(0);
    expect(analysis.counts.error).toBe(1);
    expect(analysis.rows.some((r) => r.status === 'valid' || r.status === 'warning')).toBe(true);
    expect(analysis.rows.some((r) => r.status === 'error')).toBe(true);
  });
});
