/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 3 - CROSS-CUTTING: AGRICULTURE
 * STEP 02: CLASS AREAS FOR SAMPLING
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Calculates the area per class (Classes 18 and 27) used to size the
 *                training sample draw of the next script.
 * @inputs        - Region vector (Regiones_agri_2024_c6)
 *                - Collection 6 integration image
 *                - Step 1 stable pixels (stable-samples/)
 * @outputs       - Earth Engine Asset: FeatureCollection of class areas
 *                  saved to AGRICULTURE/STEP_02/
 *                - Drive export: class areas table (optional)
 * ==============================================================================
 */

/**
 * USER PARAMETERS
 * Adjust the parameters below to calculate class areas for the target region.
 * -----------------------------------------------------------------------------------------
 */
var param = {
  country:           'COLOMBIA',
  regionId:          30220,
  regionType:        1,     // 1 - Agriculture region / 2 - General classification region
  classes:           [18, 27],
  referenceYear:     1985,
  useStable:         true,  // true: use stable pixels image; false: use reference year
  versionInputSP:    1,     // Input version of stable pixels
  driveFolder:       'RAISG-EXPORT-C7',
  cycle:             'cycle-1'
};

/**
 * IMPLEMENTATION
 * Self-invoked expression that executes the area calculation step of the methodology.
 * -----------------------------------------------------------------------------------------
 */

var basePath = 'projects/ee-mapbiomasdeveloper/assets/';

var assets = {
  basePath:      basePath + 'LULC/COLLECTION3/CROSS_CUTTING/AGRICULTURE/STEP_02/',
  regions:       basePath + 'PUBLIC_ASSETS/AUXILIARY_DATA/VECTORS/AGRICULTURE/Regiones_agri_2024_c6',
  regionsRaster: basePath + 'PUBLIC_ASSETS/AUXILIARY_DATA/RASTERS/AGRICULTURE/col-clasificacion-regiones-5',
  stablePixels:  basePath + 'LULC/COLLECTION3/CROSS_CUTTING/AGRICULTURE/STEP1_REGIONS/stable-samples/',
  referenceImage:'projects/mapbiomas-public/assets/amazon/lulc/collection6/mapbiomas_collection60_integration_v1',
};

var palette = require('users/mapbiomas_caribe/public_repo_mbcolombia:mbcolombia-col3/modules/Palettes.js').get('ColombiaCol3');

(function init(param) {
  var version = getVersion(param.cycle);

  var region = getRegion(assets.regions, assets.regionsRaster, param.regionId);
  var rasterMask = region.rasterMask;

  var country = param.country;
  var baseName = country + '-' + param.regionId + '-' + param.versionInputSP.toString();

  var classes = ee.List(param.classes).getInfo();

  var originalClasses = [ 3, 4, 5, 6, 9,11,12,13,14,15,18,19,20,21,22,23,24,25,26,29,30,31,32,33,34];
  var newClasses      = [27,27,27,27,27,27,27,27,18,27,18,27,27,18,27,27,27,27,27,27,27,27,27,27,27];

  var reference;
  if (param.useStable) {
    reference = ee.Image(assets.stablePixels + 'ME-' + baseName);
  } else {
    reference = ee.Image(assets.referenceImage)
      .select('classification_' + param.referenceYear.toString())
      .updateMask(rasterMask);
    reference = reference.remap(originalClasses, newClasses);
  }

  var areas = getAreas(reference, classes, region.vector);
  print('Area per class', areas);

  Map.addLayer(reference, {min: 0, max: palette.length - 1, palette: palette}, 'Reference');

  var tableName = 'ACR-' + country + '-' + param.regionId + '-' + version.outputVersionAreaCalc.toString();

  exportFeatures(areas, tableName, assets.basePath + tableName, param.driveFolder);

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
      inputVersionStablePixels: 1,
      outputVersionAreaCalc:    1,
    },
    'cycle-2': {
      inputVersionStablePixels: 2,
      outputVersionAreaCalc:    2,
    }
  };
  return version[cycle];
}

/**
 * Calculates per-class area (in hectares) based on the reference image.
 */
function getAreas(image, classes, region) {
  var reducer = {
    reducer:   ee.Reducer.sum(),
    geometry:  region.geometry(),
    scale:     30,
    maxPixels: 1e13
  };

  var propFilter = ee.Filter.neq('item', 'OBJECTID');

  classes.forEach(function(classId) {
    var imageArea = ee.Image.pixelArea()
      .divide(1e4)
      .mask(image.eq(classId))
      .reduceRegion(reducer);

    var area = ee.Number(imageArea.get('area')).round();

    region = region.map(function(item) {
      var props = item.propertyNames();
      var selectProperties = props.filter(propFilter);
      return item.select(selectProperties).set('ID' + classId.toString(), area);
    });

    return region;
  });

  return region;
}

/**
 * Generates the region of interest (ROI) based on the classification region vector and raster.
 */
function getRegion(regionPath, regionImagePath, regionId) {
  var region = ee.FeatureCollection(regionPath)
    .filter(ee.Filter.eq('id_regionc', param.regionId));

  var regionMask = ee.Image(regionImagePath).clip(region).gt(0).selfMask();

  return {
    vector:     region,
    rasterMask: regionMask
  };
}

/**
 * Exports area statistics to a GEE Asset and optionally to Google Drive as CSV.
 */
function exportFeatures(features, tableName, tableId, driveFolder) {
  Export.table.toAsset({
    collection:  features,
    description: tableName,
    assetId:     tableId,
  });

  var featuresTable = ee.FeatureCollection([
    ee.Feature(null, features.first().toDictionary())
  ]);

  if (driveFolder !== '' && driveFolder) {
    Export.table.toDrive({
      collection:  featuresTable,
      description: tableName + '-DRIVE',
      folder:      driveFolder,
      fileFormat:  'CSV',
    });
  }
}

var Titulo = ui.Label('Step 2.2 - Area Calculation', {
  stretch:         'horizontal',
  textAlign:       'center',
  fontWeight:      'bold',
  fontSize:        '5 px'
});

Map.add(Titulo);
