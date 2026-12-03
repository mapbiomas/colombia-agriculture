/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 4 - CROSS-CUTTING: AGRICULTURE
 * STEP 04: JOIN FILTER
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Joins the history of the previous collection with the current
 *                classification, applying patches by specific geometry.
 * @inputs        - Classification ImageCollection (agri_class)
 *                - Region vector (agri_regiones)
 *                - Previous collection integration image (integracion_agricultura)
 * @outputs       - Earth Engine Asset: joined classification image
 *                  saved to agri_filtros_c1
 * ==============================================================================
 */

// ==============================================================================================
// 1. PARÁMETROS DE CONFIGURACIÓN
// ==============================================================================================

var param = {
  code_region: 30201,
  pais: 'COLOMBIA',
  year_view: [1985, 2020, 2021, 2022, 2023], // Solo visualización  
  id_transversal: 18,
  version_input: 1,
  version_output: 11,
  List_year_add: [2022, 2023, 2024, 2025, 2026],
  remapGeometry: [
    incluir_18_2021_2022 
  ]
};

var transversales = {
  15: 'PASTOS',
  18: 'AGRICULTURA',
  24: 'URBANO',
  30: 'MINERIA',
};

// ==============================================================================================
// 2. IMPORTACIÓN DE MÓDULOS Y DEFINICIÓN DE VARIABLES
// ==============================================================================================

// Directorios y Funciones
var paths_directory = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/CollectionDirectories.js').paths;
var paths_functions = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/CollectionFunctions.js');
var palette = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/Palettes.js').get('colombiaCol4');

// Rutas de assets
var _regions = paths_directory.agri_regiones;
var result_class = paths_directory.agri_class;
var integracion_tran_last = paths_directory.integracion_agricultura;
var output_ciclo1 = paths_directory.agri_filtros_c1;

// Funciones importadas
var getRegion = paths_functions.getRegion;
var getMosaic = paths_functions.getMosaic;

// Variables de Región
var regionId = param.code_region;
var regions = getRegion(_regions, '', regionId);
var regionsLayer = regions.vector;
var regionsRaster = regions.rasterMask;
var id_transversal = param.id_transversal;

// ==============================================================================================
// 3. PROCESAMIENTO
// ==============================================================================================

// 3.1. Preparación de la colección anterior
// ----------------------------------------------------------------------------------------------
var collection_ant = ee.Image(integracion_tran_last);

collection_ant = collection_ant
  .updateMask(collection_ant.eq(id_transversal))
  .unmask(27)
  .updateMask(regionsRaster);

// 3.2. Preparación de la clasificación actual
// ----------------------------------------------------------------------------------------------
var clasificacion_act = ee.ImageCollection(result_class)
  .filter(ee.Filter.eq('region', regionId))
  .mosaic();

print('clasificacion_act', clasificacion_act);

var years_join = param.List_year_add.map(function(year) {
  return 'classification_' + year;
});

var clasificacion_join = clasificacion_act.select(years_join);
print(clasificacion_join);

// 3.3. Join inicial (Colección anterior + Clasificación nueva)
// ----------------------------------------------------------------------------------------------
var collection_join = collection_ant
  .addBands(clasificacion_join, null, true)
  .updateMask(regionsRaster);

print('collection_join', collection_join);

// 3.4. Inclusión de áreas específicas (Lógica preservada)
// ----------------------------------------------------------------------------------------------

var years_new = ee.List.sequence(1985, 2026);

function filterYears(years, startYear, endYear) {
  return years.filter(ee.Filter.and(
    ee.Filter.gte('item', startYear),
    ee.Filter.lte('item', endYear)
  ));
}

var geoms_include = param.remapGeometry;

geoms_include.forEach(function(fea) {
  var temp1 = fea.getInfo().features[0].properties;
  var t0 = temp1.t0;
  var t1 = temp1.t1;

  var filtered_years = filterYears(years_new, t0, t1).getInfo().map(function(y) {
    return 'classification_' + y;
  });

  var clasificacion_aditional_years = clasificacion_act.clip(fea);

  // Iteración sobre los años filtrados para actualizar bandas
  filtered_years.forEach(function(band) {
    var tempColJoin = collection_join.select(band);
    var tempExtraYeras = clasificacion_aditional_years.select(band);

    tempColJoin = tempColJoin.where(tempExtraYeras.eq(id_transversal), tempExtraYeras);

    // Actualiza la colección agregando la banda modificada (sobrescribe)
    collection_join = collection_join.addBands(tempColJoin, null, true);

    return tempColJoin;
  });
});

// ==============================================================================================
// 4. EXPORTACIÓN
// ==============================================================================================

var imageName = 'JOIN-' + transversales[id_transversal] + '-' + param.code_region + '-' + param.version_output;

collection_join = collection_join
  .set('code_region', param.code_region)
  .set('pais', param.pais)
  .set('version', param.version_output)
  .set('descripcion', 'join')
  .set('paso', 'S04-1');

print('collection_join final', collection_join);

Export.image.toAsset({
  'image': collection_join,
  'description': imageName,
  'assetId': output_ciclo1 + '/' + imageName,
  'pyramidingPolicy': {
    '.default': 'mode'
  },
  'region': regionsLayer.geometry().bounds(),
  'scale': 30,
  'maxPixels': 1e13
});

// ==============================================================================================
// 5. VISUALIZACIÓN
// ==============================================================================================

var vis = {
  'min': 0,
  'max': palette.length - 1,
  'palette': palette,
  'format': 'png'
};

var mosaics = getMosaic(regionsLayer);

param.year_view.forEach(function(year) {

  var mosaicYear = mosaics.filter(ee.Filter.eq('year', year))
    .mosaic();

  Map.addLayer(
    mosaicYear, {
      bands: ['swir1_median', 'nir_median', 'red_median'],
      gain: [0.08, 0.06, 0.2]
    },
    'MOSAICO ' + year.toString(),
    false
  );

  if (year < 2025) {
    Map.addLayer(
      collection_ant.select('classification_' + year),
      vis,
      'clasificacion col ant- ' + year,
      false
    );
  }

  var collection_join_check = collection_join
    .eq(id_transversal)
    .selfMask()
    .multiply(id_transversal);

  Map.addLayer(
    collection_join_check.select('classification_' + year),
    vis,
    'clasificacion nueva-' + year,
    false
  );

});