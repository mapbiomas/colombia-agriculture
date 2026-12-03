/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 4 - CROSS-CUTTING: AGRICULTURE
 * STEP 03: RANDOM FOREST CLASSIFICATION
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Trains a Random Forest classifier with the Step 2 samples and
 *                classifies the annual mosaics to extract the agriculture class.
 * @inputs        - Region vector (agri_regiones)
 *                - Step 2 training samples (agri_step_02)
 *                - Collection 3 integration image (integracion_agricultura)
 *                - Previous collection (last_collection)
 * @outputs       - Earth Engine Asset: classified multiband image
 *                  saved to agri_class
 * ==============================================================================
 */
'projects/mapbiomas-colombia/assets/LULC/COLECCION4/TRANSVERSALES/AGRICULTURA/STEP_02/samples-COLOMBIA-AGRICULTURA-CICLO-1-30201-1985-2025-p03-1'

// ==============================================================================================
// 1. PARÁMETROS DE CONFIGURACIÓN
// ==============================================================================================
var param = {
  regionId: 30201,
  country: 'COLOMBIA',
  trees: 75,
  mascara_id_12_13: true, // false
  transversal_id:18,
  yearsPreview: [
    // 1985, 1986, 1987, 1988, 1989, 1990, 1991, 1992, 
    // 1993, 1994, 1995, 1996, 1997, 1998, 1999, 2000, 
    // 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008, 
    // 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 
    // 2017, 2018, 2019, 
    2020,
    2021, 2022, 2023, 2024, 2025
  ],
  samples_start_end: [1985, 2026],
  _print: true,
  tileScale: 8,
  inputVersionSample: '1',
  outVersionClass: '1',
  GlobalSurfaceWater: 1,
  additionalSamples: {
    polygons: [geometry_18, geometry_27],
    classes: [18, 27], // clases en orden de las geometrias
    points: [2000, 100] // Numero de muestras a agregar en cada clase
  },
  additionalSamplesNoStable: {
    // MUESTRAS NO ESTABLES: Muestra24_1985_1990, Muestra27_1985_1990, Muestra27_1985
    polygons: [
      // Aquí van los polígonos si existen
    ],
    // El Numero de Muestras no estables es el total de pixeles que interceptan con el mosaico
  },
  exclusionRangoAnios: [ /*exclusion_2015_2021*/ ],
  classificationArea: { // Para Incluir o excluir el Area de clasificacion con el Buffer 
    inclusion: inclusion,
    exclusion: exclusion,
    shapefile: {
      useshp: false, // Usar geometrias ya creadas en pasos posteriores usado para ciclo2
      step: 'step3', // 'step2', 'step3'
      shpVersion: '1',
    }
  }
};

// Variables predictoras (Feature Space)
var featureSpace = [
  'gli_max', 'ndsi_median', 'blue_median', 'green_median', 'green_min',
  'nir_dry', 'swir1_wet', 'ndvi_dry', 'swir1_wet_qmo', 'ndwi_mcfeeters_median',
  'nuaci_median', 'ndvi_median', 'altitude', 'green_wet_qmo', 'ndsi_min',
  'nir_median', 'mndwi_median', 'gli_min', 'evi2_dry', 'evi2_median',
  'swir1_min', 'gli_dry', 'savi_median', 'gli_median', 'mndwi_dry',
];

// Lista completa de años a procesar
var years = [
  // 1985, 1986, 1987, 1988, 1989, 1990, 1991, 1992, 
  // 1993, 1994, 1995, 1996, 1997, 1998, 1999, 2000, 
  // 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008, 
  // 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 
  // 2017, 2018, 2019, 
  2020,
  2021, 2022, 2023, 2024, 2025, 2026
];

// Configuración del Mapa
Map.setOptions({
  mapTypeId: 'SATELLITE'
});

// ==============================================================================================
// 2. IMPORTACIÓN DE MÓDULOS Y DEFINICIÓN DE VARIABLES
// ==============================================================================================

// Directorios y Funciones
var paths_directory = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/CollectionDirectories.js').paths;
var paths_functions = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/CollectionFunctions.js');
var palette = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/Palettes.js').get('colombiaCol4');

// Rutas de assets
var _regions = paths_directory.agri_regiones;
var samples = paths_directory.agri_step_02;
var result = paths_directory.agri_class;
var integracion_agri_path = paths_directory.integracion_agricultura;
var last_collection = paths_directory.last_collection;

// Funciones importadas
var getRegion = paths_functions.getRegion;
var getMosaic = paths_functions.getMosaic;
var excludeAreas = paths_functions.excludeAreas;
var resampleCover = paths_functions.resampleCover;
var removeProperty = paths_functions.removeProperty;
var duplicateBands = paths_functions.duplicateBands;
var classifyRFTransversal = paths_functions.classifyRFTransversal;

// Asignación de variables locales desde params
var regionId = param.regionId;
var regionAsset = _regions;
var country = param.country;
var thesGSW = param.GlobalSurfaceWater;
var additionalSamples = param.additionalSamples;
var variables = featureSpace;
var trees = param.trees;
var _print = param._print;
var version_input = param.inputVersionSample.toString();
var version_out = param.outVersionClass.toString();
var samplesPath = samples;
var outputPath = result;
var exclusionAreas = param.exclusionRangoAnios;

// ==============================================================================================
// 3. PRE-PROCESAMIENTO: REGIÓN, MÁSCARAS Y DATOS AUXILIARES
// ==============================================================================================

// Definición de la región
var region = getRegion(regionAsset, '', regionId);
var regionMask = region.rasterMask;
var regionLayer = region.vector;

Map.addLayer(regionLayer, {}, 'region', false);

// Preparación de datos de integración (Colecciones previas)
var integracion_agri = ee.Image(integracion_agri_path)
  .eq(param.transversal_id)
  .selfMask();

var integrate_last_col = ee.Image(last_collection);
integrate_last_col = duplicateBands(integrate_last_col, 2);

var urbana_col3 = integrate_last_col.eq(24);
var herbazal_col3 = integrate_last_col.eq(12);
var ofnf_col3 = integrate_last_col.eq(13);

// Obtención de Mosaicos
var mosaics = getMosaic(regionLayer);

// Definición del área de clasificación y exclusiones
var classArea = regionMask;
classArea = excludeAreas(classArea, param.classificationArea.inclusion, param.classificationArea.exclusion);

if (param.classificationArea.shapefile.useshp) {
  var inclusionSHP = ee.FeatureCollection(AssetSHPIncluExclu).filter(ee.Filter.eq('type', 'inclusion'));
  var exclusionSHP = ee.FeatureCollection(AssetSHPIncluExclu).filter(ee.Filter.eq('type', 'exclusion'));
  classArea = excludeAreas(classArea, inclusionSHP, exclusionSHP);
  Map.addLayer(inclusionSHP, {}, 'inclusionSHP', false);
  Map.addLayer(exclusionSHP, {}, 'exclusionSHP', false);
}

// Función auxiliar para geometrías superpuestas
var fixOverLap = function(fea) {
  return fea.union(fea);
};

// Procesamiento de áreas de exclusión por años
if (exclusionAreas && exclusionAreas.length > 0) {
  exclusionAreas = exclusionAreas.map(fixOverLap);
  var allExclusionAreas = ee.FeatureCollection(exclusionAreas);

  var exclusionStartingMask = allExclusionAreas
    .reduceToImage(['t0'], ee.Reducer.min())
    .clipToBoundsAndScale({
      geometry: allExclusionAreas.geometry(),
      scale: 30
    });

  var exclusionFinishMask = allExclusionAreas
    .reduceToImage(['t1'], ee.Reducer.max())
    .clipToBoundsAndScale({
      geometry: allExclusionAreas.geometry(),
      scale: 30
    });
}

// Carga de Muestras de Entrenamiento
var start_samples = param.samples_start_end[0];
var end_samples = param.samples_start_end[1];
var samplesAsset = 'samples-' + country + '-AGRICULTURA-CICLO-1-' + regionId + '-' + start_samples + '-' + end_samples + '-p03-' + param.inputVersionSample;
var trainingSamples = ee.FeatureCollection(samplesPath + samplesAsset);
print('trainingSamples', trainingSamples.limit(100));

// Configuración del Clasificador
var classifier = ee.Classifier.smileRandomForest({
  numberOfTrees: trees,
});

// Datos auxiliares (Terreno y Agua)
var dem = ee.Image('JAXA/ALOS/AW3D30_V1_1').select("AVE");
var slope = ee.Terrain.slope(dem).rename('slope');
var slppost = ee.Image('projects/mapbiomas-raisg/MOSAICOS/slppost2_30_v1').rename('slppost');
var shadeMask2 = ee.Image("projects/mapbiomas-raisg/MOSAICOS/shademask2_v1").rename('shade_mask2');
var water = ee.Image("JRC/GSW1_2/GlobalSurfaceWater")
  .select('occurrence')
  .gte(thesGSW);

// Variables para el bucle
var classifiedImage = ee.Image().byte();
var regionsNoStableSample = ee.FeatureCollection(param.additionalSamplesNoStable.polygons).flatten();

// Obtener años t0 y t1 si hay muestras no estables
var yearst0 = regionsNoStableSample.aggregate_min('t0').getInfo();
var yearst1 = regionsNoStableSample.aggregate_max('t1').getInfo();

var dataset_hansen = ee.Image("UMD/hansen/global_forest_change_2023_v1_11");

// ==============================================================================================
// 4. BUCLE PRINCIPAL DE PROCESAMIENTO (POR AÑO)
// ==============================================================================================

years.forEach(function(year) {

  // 4.1. Preparación del Mosaico
  var yearMosaic = mosaics.filter(ee.Filter.eq('year', year))
    .filterBounds(regionLayer)
    .median()
    .addBands(dem.rename('altitude'))
    .addBands(slope)
    .addBands(slppost)
    .addBands(shadeMask2)
    .updateMask(regionMask);

  var yearMosaicSel = yearMosaic.select(featureSpace);
  yearMosaicSel = yearMosaicSel.updateMask(yearMosaicSel.select('blue_median'));

  // 4.2. Preparación de Muestras
  var yearSamples = trainingSamples.filter(ee.Filter.eq('year', year))
    .map(function(feature) {
      return removeProperty(feature, 'year');
    });

  // Muestras adicionales (Estables)
  if (additionalSamples.polygons.length > 0) {
    var insidePolygons = ee.FeatureCollection(additionalSamples.polygons)
      .flatten()
      .reduceToImage(['id'], ee.Reducer.first());

    var outsidePolygons = insidePolygons.mask().eq(0).selfMask();
    outsidePolygons = regionMask.updateMask(outsidePolygons);

    var outsideVector = outsidePolygons.reduceToVectors({
      reducer: ee.Reducer.countEvery(),
      geometry: regionLayer.geometry().bounds(),
      scale: 30,
      maxPixels: 1e13
    });

    var newSamples = resampleCover(yearMosaicSel, additionalSamples);

    yearSamples = yearSamples.filterBounds(outsideVector)
      .merge(newSamples);
  }

  // Muestras adicionales (No Estables)
  if (param.additionalSamplesNoStable.polygons.length > 0 && year >= yearst0 && year <= yearst1) {
    // filter by user defined region "userRegion" if exists
    var PolygonsYear = regionsNoStableSample
      .filterBounds(regionLayer)
      .filter(ee.Filter.and(
        ee.Filter.lte('t0', year),
        ee.Filter.gte('t1', year)
      ));

    var newNoStableSamples = yearMosaicSel.sampleRegions(PolygonsYear, ['reference'], 30, null, 4);

    print(year);
    // Map.addLayer(newNoStableSamples,{},'addNssample',false)
    print(newNoStableSamples.aggregate_histogram('reference'));
    yearSamples = yearSamples.merge(newNoStableSamples);
  }

  // 4.3. Clasificación
  var name = 'classification_' + year.toString();
  var name_col3 = (year == 2026 || year == 2025) ? 'classification_2024' : 'classification_' + year.toString();

  var classified = classifyRFTransversal(
    yearMosaicSel, classifier, yearSamples, [param.transversal_id]
  ).rename(name);

  // 4.4. Post-Procesamiento (Exclusiones y Máscaras)
  if (exclusionAreas && exclusionAreas.length > 0) {
    classified = classified.where(exclusionStartingMask.lte(year).and(exclusionFinishMask.gte(year)), 27);
  }

  classified = classified.where(urbana_col3.select(name_col3), 27);

  if (param.mascara_id_12_13) {
    classified = classified.where(herbazal_col3.select(name_col3), 27);
    classified = classified.where(ofnf_col3.select(name_col3), 27);
  }

  // Agregar al stack final
  classifiedImage = classifiedImage.addBands(classified.rename(name));

  // 4.5. Visualización (Preview)
  if (param.yearsPreview.indexOf(year) > -1) {
    Map.addLayer(yearMosaic, {
        bands: ['swir1_median', 'nir_median', 'red_median'],
        gain: [0.08, 0.06, 0.2]
      },
      'MosaicGreen ' + year,
      false
    );

    Map.addLayer(yearMosaic, {
        bands: ['nir_median', 'swir1_median', 'red_median'],
        gain: [0.06, 0.08, 0.2]
      },
      'MosaicRed ' + year, false
    );

    if (year > 2000 && year < 2024) {
      var str_year = ee.Number.parse(year.toString().slice(2));
      Map.addLayer(dataset_hansen.select('lossyear').eq(str_year).selfMask().updateMask(regionMask), {
        min: 0,
        max: 1,
        palette: ['#ff4d4d']
      }, 'deforestacion hansen' + ' ' + year, false);
    }

    var classified_check = classified.selfMask();

    Map.addLayer(integracion_agri.select(name_col3), {
        palette: 'red'
      },
      'col 7 ' + name_col3,
      false
    );

    Map.addLayer(classified_check.updateMask(classArea), {
        min: 0,
        max: palette.length - 1,
        palette: palette
      },
      'CLASIFICACION CICLO 1-' + year,
      false
    );
  }

});

// ==============================================================================================
// 5. EXPORTACIÓN
// ==============================================================================================

var siteName = country + '-AGRICULTURA-CICLO-1-' + regionId + '-' + version_out;

classifiedImage = classifiedImage.slice(1).updateMask(classArea).byte()
  .set({
    region: regionId,
    country: country,
    metodo: 'Random forest',
    version: version_out
  });

print('classifiedImage', classifiedImage);

Export.image.toAsset({
  image: classifiedImage,
  description: siteName,
  assetId: outputPath +'/'+ siteName,
  region: regionLayer.geometry().bounds(),
  scale: 30,
  maxPixels: 1e13,
  pyramidingPolicy: {
    '.default': 'mode'
  },
});
'LULC/COLECCION4/TRANSVERSALES/AGRICULTURA/clasificacion/COLOMBIA-AGRICULTURA-CICLO-1-30201-1'
// ==============================================================================================
// 6. CAPAS DE APOYO (REFERENCIA)
// ==============================================================================================

// var CultivosSINCHI = ee.FeatureCollection('projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/COLOMBIA/CultivosSINCHI2022').filterBounds(param.reg)
// Map.addLayer(CultivosSINCHI, {color:'fffe61',fillColor: '77942E'} , "CultivosSINCHI",false);

// var BosquesSINCHI = ee.FeatureCollection('projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/COLOMBIA/BosqueSINCHI2022').filterBounds(param.reg)
// Map.addLayer(BosquesSINCHI, {color:'00a91c',fillColor: '77942E'} , "BosqueSINCHI",false);

// var PastosSINCHI2023 = ee.FeatureCollection('projects/ee-mapmiomasorinoquia/assets/DATOS_AUXILIARES_PASTOS/PASTOS_SINCHI_2023').filterBounds(regionLayer)
// Map.addLayer(PastosSINCHI2023, {color:'4dff6a',fillColor: '77942E'} , "PastosSINCHI2023",false);

// var Plantaciones = ee.FeatureCollection('projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/COLOMBIA/PlantacionesForestales2020').filterBounds(param.reg)
// Map.addLayer(Plantaciones, {color:'lightgreen',fillColor: '77942E'} , "Plantaciones",false);

// var Palma = ee.FeatureCollection("users/kahuertas/PalmaAceiteColombia2018").filterBounds(param.reg)
// Map.addLayer(Palma, {color: 'blue'},'Palma de Aceite',false);

// var Coca2021 = ee.FeatureCollection("projects/mapbiomaspacificodos/assets/Grillas_1k_coca_2021").filterBounds(param.reg)
// Map.addLayer(Coca2021, {color:'Khaki',fillColor: '77942E'} , "Coca año 2021",false);