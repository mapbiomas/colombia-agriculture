/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 4 - CROSS-CUTTING: AGRICULTURE
 * STEP 02: EXTRACT TRAINING SAMPLES
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Generates stratified random samples for training the Random Forest
 *                classifier from the stable pixels of Step 1. Supports a list of
 *                reference years (dynamic sampling).
 * @inputs        - Region vector (agri_regiones)
 *                - Collection 3 integration image (integracion_agricultura)
 *                - Step 1 stable pixels (agri_pixeles_estables)
 * @outputs       - Earth Engine Asset: FeatureCollection of training samples
 *                  saved to agri_step_02
 * ==============================================================================
 */


/**
 * ==============================================================================================
 * PARÁMETROS DE USUARIO
 * ==============================================================================================
 */
var param = {
  pais: 'COLOMBIA',
  regionId: 30105,
  cantPixeleEstables: 30,
  yearsPreview: [2020,2025],
  versionoutput: 1,
  transversal_id: 18,
  
  estable: false,
  
  // CAMBIO: Ahora acepta una lista de años para el muestreo dinámico
  referenceYear: [2022, 2023, 2024], 
  
  AssetMaskRaster:
  // '',
    'projects/mapbiomas-raisg/DATOS_AUXILIARES/RASTERS/COLOMBIA/PastosSINCHI2022',

  remapStablePixel: {
    polygons: [] // Se define vacío por seguridad, agregar polígonos si es necesario
  },

  classValues: [18, 27],

  samples: [
    50, // agricultura
    50  // no agricultura
  ],

  variables: [
    // (opcional) selección de variables del mosaico
  ]
};


/**
 * ==============================================================================================
 * AÑOS A PROCESAR (General)
 * ==============================================================================================
 */
var years = [
  1985, 1986, 1987, 1988,
  1989, 1990, 1991, 1992,
  1993, 1994, 1995, 1996,
  1997, 1998, 1999, 2000,
  2001, 2002, 2003, 2004,
  2005, 2006, 2007, 2008,
  2009, 2010, 2011, 2012,
  2013, 2014, 2015, 2016,
  2017, 2018, 2019, 2020,
  2021, 2022, 2023, 2024,
  2025, 2026
];


/**
 * ==============================================================================================
 * IMPORTACIÓN DE MÓDULOS
 * ==============================================================================================
 */
var paths_directory = require(
  'users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/CollectionDirectories.js'
).paths;

var paths_functions = require(
  'users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/CollectionFunctions.js'
);

var palette = require(
  'users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/Palettes.js'
).get('colombiaCol4');


/**
 * ==============================================================================================
 * VARIABLES GLOBALES
 * ==============================================================================================
 */
var regionsPath        = paths_directory.agri_regiones;
var integracion_pastos = paths_directory.integracion_agricultura;
var outputs            = paths_directory.agri_step_02;

var getRegion         = paths_functions.getRegion;
var getMosaic         = paths_functions.getMosaic;
var remapWithPolygons = paths_functions.remapWithPolygons;
var getSamples        = paths_functions.getSamples;
var pointsYearSet     = paths_functions.pointsYearSet;

var nSamples = param.samples;
var integracion_agricultura  = paths_directory.integracion_agricultura;
var referenceImage      = integracion_agricultura;

/**
 * ==============================================================================================
 * DEFINICIÓN DE REGIÓN
 * ==============================================================================================
 */
var regions_   = getRegion(regionsPath, '', param.regionId);
var regions    = regions_.vector;
var regionMask = regions_.rasterMask;

Map.addLayer(regions, {}, 'regions', false);

/**
 * ==============================================================================================
 * VARIABLES TOPOGRÁFICAS (TERRAIN + HAND)
 * ==============================================================================================
 */
var terrain = ee.call('Terrain', ee.Image('USGS/SRTMGL1_003'))
                 .clip(regions);

var elevacion = terrain.select('elevation').rename('altitude');
var pendiente = terrain.select('slope').rename('slope');


var hand30_100  = ee.ImageCollection('users/gena/global-hand/hand-100');
var hand30_1000 = ee.Image('users/gena/GlobalHAND/30m/hand-1000');
var hand90_1000 = ee.Image('users/gena/GlobalHAND/90m-global/hand-1000');
var hand30_5000 = ee.Image('users/gena/GlobalHAND/30m/hand-5000');
var swbd        = ee.Image('MODIS/MOD44W/MOD44W_005_2000_02_24');
var altitude    = ee.Image('JAXA/ALOS/AW3D30_V1_1');


altitude = altitude.select('AVE').rename('altitude');

var slope = ee.Terrain
  .slope(altitude)
  .int8()
  .rename('slope');


hand30_100 = hand30_100.mosaic().focal_mean(0.1);

swbd = swbd.select('water_mask');

var swbdMask = swbd
  .unmask()
  .not()
  .focal_median(1);


var thresholds = [0, 1, 2, 5, 10];
var HANDm = ee.List([]);

thresholds.map(function(th) {
  var water = hand30_100
    .lte(th)
    .focal_max(1)
    .focal_mode(2, 'circle', 'pixels', 5)
    .mask(swbdMask);
  HANDm = HANDm.add(water.mask(water));
});


var HAND_water = ee.ImageCollection(HANDm);

hand30_100  = hand30_100.rename('hand30_100');
hand30_1000 = hand30_1000.rename('hand30_1000');
hand30_5000 = hand30_5000.rename('hand30_5000');
hand90_1000 = hand90_1000.rename('hand90_1000');

HAND_water = HAND_water.toBands();

var hands = hand30_100
  .addBands(hand30_1000)
  .addBands(hand30_5000)
  .addBands(hand90_1000)
  .addBands(HAND_water);


/**
 * ==============================================================================================
 * MUESTREO SOBRE MOSAICOS
 * ==============================================================================================
 */
var mosaics = getMosaic(regions);

if (param.variables.length > 0) {
  mosaics = mosaics.select(param.variables);
}

mosaics = mosaics.map(function(img){
  return img.addBands([altitude,hands,pendiente])
})


var allPoints;

if (param.estable){
  
  print('Ejecutando modo estable acumulado');

  integracion_pastos = ee.Image(integracion_pastos)
    .selfMask()
    .clip(regions)
    .eq(param.transversal_id);

  var acumulado = integracion_pastos
    .reduce('sum')
    .selfMask();
    
  var agricultura = acumulado
    .gte(param.cantPixeleEstables)
    .rename('reference')
    .updateMask(regionMask);
    
  var stats = acumulado.reduceRegion({
    reducer: ee.Reducer.minMax(),
    geometry: regions.geometry(),
    scale: 30,
    bestEffort: true
  });
  print('Estadísticas Acumulado:', stats);

  var notAgri = ee.Image(0)
    .where(regionMask.eq(1), 27)
    .selfMask();

  var stableReference = ee.Image(0)
    .where(notAgri, 27)
    .where(agricultura.eq(1), param.transversal_id)
    .updateMask(regionMask)
    .rename('reference');
    
  // Aplicar corrección con polígonos si existen
  if(param.remapStablePixel.polygons && param.remapStablePixel.polygons.length > 0) {
     stableReference = remapWithPolygons(stableReference, param.remapStablePixel.polygons);
  }

  // Aplicar Máscara Externa (SINCHI)
  if (param.AssetMaskRaster.length > 0) {
    var t = ee.Image(param.AssetMaskRaster);
    stableReference = stableReference.updateMask(t.eq(0));
  }

  // Muestreo sobre todos los años usando la geometría estable
  var training = getSamples(
    stableReference,
    mosaics,
    param.classValues,
    [nSamples[0], nSamples[1]],
    years,
    regions
  );
  
  allPoints = pointsYearSet(training, years);

} else {
  print('Ejecutando muestreo para los años:', param.referenceYear);

  var collectionList = param.referenceYear.map(function(y) {
    
    var yearForMap = y;
    if (y === 2025 || y === 2026) {
      yearForMap = 2024;
      // print('Usando mapa 2024 para el año: ', y); // (Opcional: para depuración)
    }
    
    var currentRef = ee.Image(referenceImage)
      .select('classification_' + yearForMap)
      .unmask(27) // Asumimos fondo (27) si está enmascarado
      .updateMask(regionMask);

    // Reclasificación: ID Objetivo vs Fondo (27)
    // Si el píxel es transversal_id (18), se mantiene. Todo lo demás se convierte en 27.
    var binaryRef = ee.Image(0)
       .where(currentRef.neq(param.transversal_id), 27) 
       .where(currentRef.eq(param.transversal_id), param.transversal_id)
       .rename('reference');
       
    // Aplicar Polígonos/Máscaras 
    if(param.remapStablePixel.polygons && param.remapStablePixel.polygons.length > 0) {
       binaryRef = remapWithPolygons(binaryRef, param.remapStablePixel.polygons);
    }

    if (param.AssetMaskRaster.length > 0) {
      var t = ee.Image(param.AssetMaskRaster);
      binaryRef = binaryRef.updateMask(t.neq(0));
    }
    
    binaryRef = binaryRef.updateMask(regionMask);

    var training = getSamples(
      binaryRef,
      mosaics,
      param.classValues,
      [nSamples[0], nSamples[1]],
      [y], // Solo muestrear el mosaico que coincide con este año
      regions
    );
    
    var allPoints_ = pointsYearSet(training, [y]);

    return allPoints_;
  });

  allPoints = ee.FeatureCollection(collectionList).flatten();
}


// Visualización
var styledPoints = ee.FeatureCollection(allPoints)
  .map(function(pt) {
    var classId = pt.get('reference');
    var color   = ee.List(palette).get(classId);
    return pt.set({ style: { color: color } });
  });

Map.addLayer(styledPoints.style({ styleProperty: 'style', width: 1.5 }), {}, 'MUESTRAS GEOMETRÍA DINÁMICA');
print('Cantidad Total de Puntos Generados:', allPoints.size());
print('Vista Previa de Estructura:', allPoints.limit(5));

/**
 * ==============================================================================================
 * EXPORTACIÓN
 * ==============================================================================================
 */
// Ajustamos el nombre del archivo para reflejar si es multi-año o simple
var fileName =
  'samples-COLOMBIA-AGRICULTURA-CICLO-1-' +
  param.regionId  +
  '-1985-2026-p03-' +
  param.versionoutput;

Export.table.toAsset(
  allPoints,
  fileName,
  outputs + fileName
);

var nClassSamples = allPoints
  .reduceColumns(ee.Reducer.toList(), ['reference'])
  .get('list');

nClassSamples = ee.List(nClassSamples)
  .reduce(ee.Reducer.countDistinct());

print('Conteo Clases Distintas:', nClassSamples);

