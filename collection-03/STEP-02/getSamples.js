/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 3 - CROSS-CUTTING: AGRICULTURE
 * STEP 02: EXTRACT TRAINING SAMPLES
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Generates stratified random samples for training the Random Forest
 *                classifier from the Step 1 stable pixels and the class areas, using
 *                annual mosaic variables.
 * @inputs        - Region vector (Regiones_agri_2024_c6)
 *                - Step 1 stable pixels (muestras-estables/)
 *                - Step 2 class areas
 *                - Mosaic ImageCollections (mosaics-6, col-amazonia-pathrow)
 * @outputs       - Earth Engine Asset: FeatureCollection of training samples
 *                  saved to AGRICULTURA/STEP_02/
 * ==============================================================================
 */

/**
 * USER PARAMETERS
 * Adjust the parameters below to generate training samples for the target region.
 * NOTE: Ensure geometry18, geometry27, and any additional geometries are defined in Imports.
 * -----------------------------------------------------------------------------------------
 */

var Geom01 = ee.FeatureCollection([]);
var Geom02 = ee.FeatureCollection([]);
var GeomAdditional = [geometry18, geometry27];

var param = {
  country:             'COLOMBIA',
  regionId:            30220,
  samplesStartEnd:     [1985, 2025],
  regionType:          1,    // 1 - Agriculture region / 2 - General classification region
  sampleSize:          1000,
  minSamples:          500,
  classes:             [18, 27],
  versionInputSP:      1,    // Input version of stable pixels
  versionInputCA:      1,    // Input version of area calculation
  versionOut:          1,    // Output version of samples
  yearsPreview:        [1986, 2023],
  assetMaskRaster:     '',   // Optional raster asset path used to mask the region
  variables:           [],   // Leave empty to use all available bands
  addAdditionalPoints: 1,    // 0 - disabled; 1 - merge additional collected points
  additionalPoints:    ee.FeatureCollection([]),
  addAltitude:         1,    // 0 - disabled; 1 - add altitude band
  addSlope:            1,    // 0 - disabled; 1 - add slope band
  cycle:               'cycle-1',
  regionVector:        '',
};

/**
 * IMPLEMENTATION
 * Self-invoked expression that executes the sample generation step of the methodology.
 * -----------------------------------------------------------------------------------------
 */

var basePath = 'projects/mapbiomas-colombia/assets/';

var assets = {
  regions:         basePath + 'DATOS_AUXILIARES/VECTORES/AGRICULTURA/Regiones_agri_2024_c6',
  regionesMosaicos:'projects/ee-mapbiomasdeveloper/assets/PUBLIC_ASSETS/AUXILIARY_DATA/VECTORS/regiones-mosaicos-2024-buffer-250',
  stablePixels:    basePath + 'LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/STEP_02/muestras-estables/',
  classAreas:      basePath + 'LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/STEP_02/',
  outputs:         basePath + 'LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/STEP_02/',
};

var palette = require('users/mapbiomas_caribe/public_repo_mbcolombia:mbcolombia-col3/modules/Palettes.js').get('ColombiaCol3');

var PuntosMuestrasBase;
GeomAdditional.forEach(function(item) {
  param.additionalPoints = param.additionalPoints.merge(item);
});

(function init(param) {
  var rgb = ['swir1_median', 'nir_median', 'red_median'];
  var years = param.yearsPreview;
  print('Preview years', years);
  var regionId = param.regionId;

  var version = getVersion(param.cycle);
  var vSamples = version.inputVersionStablePixels;
  var vAreas   = version.inputVersionAreaCalc;

  var region = getRegion(assets.regions, regionId);
  var vector = region.vector;
  param.regionVector = region.vector;

  var country = param.country;
  country = country.replace('Ú', 'U').replace(' ', '_');
  var countryRegion = country + '-' + regionId;

  var mosaics = getMosaic(vector);

  var stablePixels = ee.Image(assets.stablePixels + 'ME-' + countryRegion + '-' + vSamples)
    .updateMask(region.rasterMask)
    .rename('reference');
  stablePixels = stablePixels.mask(stablePixels.neq(21));

  var classAreas = ee.FeatureCollection(assets.classAreas + 'ACR-' + countryRegion + '-' + vAreas);
  var classAreasDictionary = classAreas.first().toDictionary();

  var classNames = classAreasDictionary.keys()
    .filter(ee.Filter.stringContains('item', 'ID'));

  var classIds = classNames.map(function(name) {
    var classId = ee.String(name).split('D').get(1);
    return ee.Number.parse(classId);
  });

  var areas = classNames.map(function(name) {
    return classAreasDictionary.get(name);
  });

  var totalArea = areas.reduce(ee.Reducer.sum());

  var pointsPerClass = areas.map(function(area) {
    return getPointsByArea(area, totalArea, param.sampleSize, param.minSamples);
  });

  var training = getSamples(stablePixels, mosaics, classIds, pointsPerClass);
  var points = training.points;
  PuntosMuestrasBase = training.points;

  print('Total points', PuntosMuestrasBase.size());
  print('Sample point count');
  param.classes.forEach(function(cls) {
    print('Points for class ' + cls + ':', training.points.filter(ee.Filter.eq('reference', cls)).size());
  });

  param.classes.forEach(function(cls) {
    print('Additional points for class ' + cls + ':', param.additionalPoints.filter(ee.Filter.eq('reference', cls)).size());
  });

  print('-------------------------------');

  addLayersToMap(points, stablePixels, mosaics, years, vector);

  var zipped = classNames.zip(areas).zip(pointsPerClass);
  zipped = zipped.map(function(item) {
    item = ee.List(item);
    var item0 = ee.List(item.get(0));
    var id    = ee.String(item0.get(0)).replace('ID', 'Class ');
    var area  = ee.String(item0.get(1));
    var pts   = ee.String(item.get(1));
    return ee.String(id).cat(', Area: ').cat(area).cat(', Samples: ').cat(pts);
  });

  var samples = zipped.map(function(item) {
    var pts = ee.String(item).split('Samples: ');
    pts = ee.List(pts).get(1);
    return ee.Number.parse(pts);
  });

  print('Stable pixels', stablePixels);
  print('Mosaics', mosaics);
  print('Region', classAreas.first());
  print('Statistics per class', zipped);

})(param);

/**
 * FUNCTIONS
 * -----------------------------------------------------------------------------------------
 */

/**
 * Returns version numbers for each processing cycle.
 */
function getVersion(cycle) {
  var version = {
    'cycle-1': {
      inputVersionStablePixels: param.versionInputSP,
      inputVersionAreaCalc:     param.versionInputCA,
      outputVersion:            param.versionOut,
    },
    'cycle-2': {
      inputVersionStablePixels: param.versionInputSP,
      inputVersionAreaCalc:     param.versionInputCA,
      outputVersion:            param.versionOut,
    }
  };
  return version[cycle];
}

/**
 * Returns the full list of classification years.
 */
function ALL_YEARS() {
  return [
    1985, 1986, 1987, 1988, 1989, 1990, 1991, 1992, 1993, 1994, 1995,
    1996, 1997, 1998, 1999, 2000, 2001, 2002, 2003, 2004, 2005, 2006,
    2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017,
    2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025
  ];
}

/**
 * Generates the region of interest (ROI) based on the classification region vector.
 */
function getRegion(regionPath, regionId) {
  var region = ee.FeatureCollection(regionPath)
    .filter(ee.Filter.eq('id_regionc', regionId));

  var setVersion = function(item) { return item.set('version', 1); };

  var regionMask = region
    .map(setVersion)
    .reduceToImage(['version'], ee.Reducer.first());

  if (param.assetMaskRaster.length > 0) {
    var maskRaster = ee.Image(param.assetMaskRaster);
    regionMask = regionMask.mask(maskRaster.eq(0));
  }

  return {
    vector:     region,
    rasterMask: regionMask
  };
}

/**
 * Calculates the proportional number of training points per class based on area.
 */
function getPointsByArea(singleArea, totalArea, sampleSize, minSamples) {
  return ee.Number(singleArea)
    .divide(totalArea)
    .multiply(sampleSize)
    .round()
    .int16()
    .max(minSamples);
}

/**
 * Collects training samples across all years from the stable pixels and mosaic bands.
 */
function getSamples(stablePixels, mosaics, classIds, pointsPerClass) {
  var years = ee.List(ALL_YEARS());
  var keys = years.map(function(year) {
    return ee.String('samples-').cat(ee.String(year));
  });

  var country = param.country;
  country = country.replace('Ú', 'U').replace(' ', '_');

  var altitude = ee.Image('JAXA/ALOS/AW3D30_V1_1').select('AVE').rename('altitude');
  var slope    = ee.Terrain.slope(altitude).int8().rename('slope');

  var hand30_100  = ee.ImageCollection('users/gena/global-hand/hand-100');
  var hand30_1000 = ee.Image('users/gena/GlobalHAND/30m/hand-1000');
  var hand90_1000 = ee.Image('users/gena/GlobalHAND/90m-global/hand-1000');
  var hand30_5000 = ee.Image('users/gena/GlobalHAND/30m/hand-5000');
  var swbd        = ee.Image('MODIS/MOD44W/MOD44W_005_2000_02_24').select('water_mask');

  var swbdMask = swbd.unmask().not().focal_median(1);
  var thresholds = [0, 1, 2, 5, 10];

  hand30_100 = hand30_100.mosaic().focal_mean(0.1);

  var HANDm = ee.List([]);
  thresholds.map(function(th) {
    var water = hand30_100.lte(th)
      .focal_max(1)
      .focal_mode(2, 'circle', 'pixels', 5)
      .mask(swbdMask);
    HANDm = HANDm.add(water.mask(water).set('hand', 'water_HAND_<_' + th + 'm'));
  });

  var HAND_water = ee.ImageCollection(HANDm);

  hand30_100  = hand30_100.rename('hand30_100');
  hand30_1000 = hand30_1000.rename('hand30_1000');
  hand30_5000 = hand30_5000.rename('hand30_5000');
  hand90_1000 = hand90_1000.rename('hand90_1000');

  HAND_water = HAND_water.toBands().rename([
    'water_HAND_0m', 'water_HAND_1m', 'water_HAND_2m',
    'water_HAND_5m', 'water_HAND_10m'
  ]);
  HAND_water = ee.ImageCollection([
    ee.Image(0), ee.Image(0), ee.Image(0), ee.Image(0), ee.Image(0)
  ]).toBands().rename([
    'water_HAND_0m', 'water_HAND_1m', 'water_HAND_2m',
    'water_HAND_5m', 'water_HAND_10m'
  ]).where(HAND_water.gte(0), HAND_water);

  var hands = hand30_100
    .addBands(hand30_1000)
    .addBands(hand30_5000)
    .addBands(hand90_1000)
    .addBands(HAND_water);

  var points = stablePixels
    .addBands(ee.Image.pixelLonLat())
    .stratifiedSample({
      numPoints:   0,
      classBand:   'reference',
      region:      stablePixels.geometry(),
      scale:       30,
      seed:        1,
      geometries:  true,
      dropNulls:   false,
      classValues: classIds,
      classPoints: pointsPerClass
    });

  if (param.addAdditionalPoints > 0) {
    points = points.merge(param.additionalPoints);
  }

  var trainingSamples2;
  var allSamples = ee.FeatureCollection([]);
  var Ini = 0;
  var Years = ALL_YEARS();

  Years.forEach(function(Y) {
    var yearMosaic = mosaics.filter(ee.Filter.eq('year', Y)).mosaic();

    if (param.addAltitude > 0) yearMosaic = yearMosaic.addBands(altitude);
    if (param.addSlope > 0)    yearMosaic = yearMosaic.addBands(slope);

    yearMosaic = yearMosaic.addBands(hands);

    if (param.variables.length > 0) yearMosaic = yearMosaic.select(param.variables);

    yearMosaic = yearMosaic.clip(param.regionVector);

    var training = stablePixels
      .addBands(yearMosaic)
      .sampleRegions({
        collection: points,
        properties: ['reference'],
        scale:      30,
        geometries: true,
        tileScale:  2
      });

    training = training.map(function(feature) {
      return feature.set('year', Y);
    });

    if (Ini === 0) {
      trainingSamples2 = training;
      Ini = 1;
    } else {
      trainingSamples2 = training;
    }

    allSamples = allSamples.merge(training);
  });

  print(Years.slice(-1));

  var samplesStart = param.samplesStartEnd[0];
  var samplesEnd   = param.samplesStartEnd[1];
  var filename = 'samples-' + country + '-' + param.regionId + '-' +
    samplesStart + '-' + samplesEnd + '-p03-' + param.versionOut;

  Export.table.toAsset(
    allSamples,
    filename,
    assets.outputs + filename
  );

  return {
    data:   ee.Dictionary.fromLists(keys, trainingSamples2),
    points: points
  };
}

/**
 * Adds training sample layers and mosaics to the map for visual inspection.
 */
function addLayersToMap(training, stablePixels, mosaic, years, region) {
  years.forEach(function(year) {
    var filtered = mosaic.filter(ee.Filter.eq('year', year)).mosaic().clip(region);
    Map.addLayer(filtered, {bands: ['swir1_median', 'nir_median', 'red_median'], gain: [0.08, 0.06, 0.2]}, 'Mosaic Green ' + year, false);
    Map.addLayer(filtered, {bands: ['nir_median', 'swir1_median', 'red_median'], gain: [0.06, 0.08, 0.2]}, 'Mosaic Red ' + year, false);
  });

  Map.addLayer(stablePixels, {min: 0, max: palette.length - 1, palette: palette}, 'Stable Pixels');
  Map.addLayer(region.style({fillColor: '00000066'}), {}, 'Region');

  param.classes.forEach(function(cls) {
    var styledPoints = ee.FeatureCollection(
      training.filter(ee.Filter.eq('reference', cls))
        .map(function(point) {
          var classId = point.get('reference');
          var color = ee.List(palette).get(classId);
          return point.set({style: {color: color}});
        })
    );
    Map.addLayer(styledPoints.style({styleProperty: 'style', width: 1.5}), {}, 'Training samples c-' + cls);
  });

  if (param.addAdditionalPoints > 0) {
    param.classes.forEach(function(cls) {
      Map.addLayer(
        param.additionalPoints.filter(ee.Filter.eq('reference', cls)),
        {color: '#FFFF00'},
        'Complementary samples C ' + cls
      );
    });
  }
}

/**
 * Exports training samples to GEE Asset per year.
 */
function exportSamples(samples, outputDir, country, regionId, version) {
  var years = ALL_YEARS();
  years.forEach(function(year) {
    var sampleYear = samples.get('samples-' + year);
    var yearInt = parseInt(year, 10);
    var collection = ee.FeatureCollection(sampleYear).map(function(feature) {
      return feature.set('year', yearInt);
    });
    var filename = 'samples-' + country + '-' + regionId + '-' + year + '-p03-' + version;
    print(collection.limit(10));
  });
}

/**
 * Retrieves and clips image mosaics to the region of interest.
 */
function getMosaic(regionObj) {
  var mosaicsColPaths = [
    'projects/mapbiomas-colombia/assets/MOSAICOS/mosaics-3-ct',
    'projects/mapbiomas-raisg/MOSAICOS/mosaics-6',
    'projects/mapbiomas-colombia/assets/MOSAICOS/mosaics-3',
    'projects/mapbiomas-raisg/MOSAICOS/col-amazonia-pathrow'
  ];

  var mergedMosaics = ee.ImageCollection(mosaicsColPaths[0])
    .merge(ee.ImageCollection(mosaicsColPaths[1]))
    .merge(ee.ImageCollection(mosaicsColPaths[2]))
    .merge(ee.ImageCollection(mosaicsColPaths[3]))
    .filter(ee.Filter.eq('country', 'COLOMBIA'));

  var regionMosaics = ee.FeatureCollection(assets.regionesMosaicos);

  return mergedMosaics.filterBounds(regionObj).map(function(img) {
    return img
      .clip(regionMosaics.filter(ee.Filter.eq('id_region', img.get('region_code'))))
      .clip(regionObj);
  });
}

// Supporting reference layers
var CultivosSINCHI = ee.FeatureCollection('projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/COLOMBIA/CultivosSINCHI2022').filterBounds(param.regionVector);
Map.addLayer(CultivosSINCHI, {color: 'fffe61', fillColor: '77942E'}, 'CultivosSINCHI', false);

var BosquesSINCHI = ee.FeatureCollection('projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/COLOMBIA/BosqueSINCHI2022').filterBounds(param.regionVector);
Map.addLayer(BosquesSINCHI, {color: '00a91c', fillColor: '77942E'}, 'BosquesSINCHI', false);

var PastosSINCHI = ee.FeatureCollection('projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/COLOMBIA/PastosSINCHI2022').filterBounds(param.regionVector);
Map.addLayer(PastosSINCHI, {color: '4dff6a', fillColor: '77942E'}, 'PastosSINCHI', false);

var Plantaciones = ee.FeatureCollection('projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/COLOMBIA/PlantacionesForestales2020').filterBounds(param.regionVector);
Map.addLayer(Plantaciones, {color: 'lightgreen', fillColor: '77942E'}, 'Plantations', false);

var Palma = ee.FeatureCollection('users/kahuertas/PalmaAceiteColombia2018').filterBounds(param.regionVector);
Map.addLayer(Palma, {color: 'blue'}, 'Oil Palm', false);

var Coca2021 = ee.FeatureCollection('projects/mapbiomaspacificodos/assets/Grillas_1k_coca_2021').filterBounds(param.regionVector);
Map.addLayer(Coca2021, {color: 'Khaki', fillColor: '77942E'}, 'Coca 2021', false);

var Titulo = ui.Label('Step 2.3 - Training Samples and Variable Selection', {
  stretch:    'horizontal',
  textAlign:  'center',
  fontWeight: 'bold',
  fontSize:   '5 px'
});

Map.add(Titulo);
