/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 3 - CROSS-CUTTING: AGRICULTURE
 * STEP 01: REFERENCE AREAS
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Identifies the stable agriculture pixels (Class 18) and builds the
 *                exclusion and inclusion areas used to draw training samples.
 * @inputs        - Region vector (Regiones_agri_2024_c6)
 *                - Collection 6 integration image
 *                - Mosaic ImageCollections (mosaics-6, col-amazonia-pathrow)
 *                - Exclusion / inclusion polygons (Code Editor imports)
 * @outputs       - Earth Engine Asset: stable pixels image
 *                  saved to AGRICULTURE/STEP1_REGIONS/stable-samples/
 * ==============================================================================
 */

/**
 * USER PARAMETERS
 * Adjust the parameters below to generate the stable pixels image for the target region.
 * NOTE: polygon-based exclusion occurs AFTER class remapping — any class not remapped via
 * the polygons in param.exclusion.polygons will be discarded.
 * NOTE: Ensure Inc18, Exc27, Exc21, and Mascara_PixelEstable are defined in your Imports.
 * -----------------------------------------------------------------------------------------
 */
var param = {
  country: 'COLOMBIA',
  regionId: 30220,
  classes: [18, 21, 27],
  regionType: 1, // 1 - Agriculture region / 2 - General classification region
  yearsPreview: [1985, 2021, 2023],
  versionoutput: 1,
  remap: { // 18 - Agriculture  27 - Non-agriculture
    from: [ 3, 4, 5, 6, 9,11,12,13,14,15,18,19,20,21,22,23,24,25,26,29,30,31,32,33,34,35],
    to:   [27,27,27,27,21,27,27,27,21,21,21,27,27,21,27,27,27,21,27,27,27,27,27,27,27,21]
  },
  exclusion: {
    years: [],
    classes: [],
    noExcludeClass: [],
    polygons: [Inc18, Exc27, Exc21],
    shape: '',
  },
  driveFolder: 'DRIVE-EXPORT-C7',
};

/**
 * IMPLEMENTATION
 * Self-invoked expression that executes the stable pixels step of the methodology.
 * -----------------------------------------------------------------------------------------
 */

var basePath = 'projects/ee-mapbiomasdeveloper/assets/';

var assets = {
  basePath:          basePath + 'LULC/COLLECTION3/CROSS_CUTTING/AGRICULTURE/STEP1_REGIONS/',
  regions:           basePath + 'PUBLIC_ASSETS/AUXILIARY_DATA/VECTORS/AGRICULTURE/Regiones_agri_2024_c6',
  regionsRaster:     basePath + 'PUBLIC_ASSETS/AUXILIARY_DATA/RASTERS/AGRICULTURE/col-clasificacion-regiones-5',
  regionesMosaicos:  basePath + 'PUBLIC_ASSETS/AUXILIARY_DATA/VECTORS/regiones-mosaicos-2024-buffer-250',
  collection6:       'projects/mapbiomas-public/assets/amazon/lulc/collection6/mapbiomas_collection60_integration_v1',
};

var stablePixelsExport;
(function init(param) {
  var version = param.versionoutput;

  var regionId = param.regionId;
  var region = getRegion(assets.regions, assets.regionsRaster, regionId);
  var regionMask = region.rasterMask;

  var country = param.country;
  var countryRegion = country + '-' + regionId;

  var shapePath = assets.basePath + country + '/';
  var shapeName = param.exclusion.shape;
  var fullRegion = regionMask;

  var image = ee.Image(assets.collection6).updateMask(fullRegion);
  image = selectBands(image, param.exclusion.years);
  print('Years used', image.bandNames());

  var classes = ee.List.sequence(1, 34);
  classes = classes.removeAll(param.exclusion.classes).getInfo();
  var stablePixels = getStablePixels2(image, classes, region.vector);

  var originalClasses = param.remap.from;
  var newClasses = param.remap.to;
  stablePixels = stablePixels.remap(originalClasses, newClasses);
  fullRegion = fullRegion.mask(stablePixels.gt(0));

  var NewMask = excludeAreas(fullRegion, stablePixels, shapePath, shapeName);

  stablePixels = stablePixels.mask(NewMask.gt(0));
  var Img27 = ee.Image.constant(27).clip(region.vector);
  stablePixels = Img27.where(stablePixels, stablePixels);

  var polygons = param.exclusion.polygons;
  stablePixels = remapWithPolygons(stablePixels, polygons);
  stablePixels = stablePixels.mask(stablePixels.gt(0));

  var variables = ['nir_median', 'swir1_median', 'red_median'];
  var mosaics = getMosaic(region.vector, variables);

  var assetData = {
    asset: assets.collection6,
    region: region,
    years: param.yearsPreview
  };

  stablePixelsExport = stablePixels;
  
  if (typeof Mascara_PixelEstable !== 'undefined') {
    if (Mascara_PixelEstable.size().getInfo() > 0) {
      stablePixelsExport = stablePixelsExport
        .clip(Mascara_PixelEstable)
        .selfMask();
    }
  }

  stablePixelsExport = stablePixelsExport.remap({
    from: [21, 18, 27],
    to:   [18, 18, 27],
  });

  addLayersToMap(stablePixels, stablePixelsExport, mosaics, assetData);

  var imageName = 'ME-' + countryRegion + '-' + version;
  var assetId = assets.basePath + 'stable-samples/' + imageName;
  var driveFolder = param.driveFolder;
  var vector = region.vector;

  var props = {
    code_region: param.regionId,
    country: country,
    version: version.toString(),
    step: 'P02'
  };

  stablePixels = stablePixels.set(props);

  exportImage(stablePixels, imageName, assetId, vector, driveFolder);

})(param);

/**
 * FUNCTIONS
 * -----------------------------------------------------------------------------------------
 */

/**
 * Reclassifies image bands according to from/to class lists.
 */
function remapBands(image, originalClasses, newClasses) {
  var bandNames = image.bandNames().getInfo();
  var collectionList = ee.List([]);

  bandNames.forEach(function(bandName) {
    var remapped = image.select(bandName).remap(originalClasses, newClasses);
    collectionList = collectionList.add(remapped.byte().rename(bandName));
  });

  var collectionRemap = ee.ImageCollection(collectionList);
  image = collectionRemap.toBands();

  var actualBandNames = image.bandNames();
  var singleClass = actualBandNames.slice(1)
    .iterate(
      function(bandName, previousBand) {
        bandName = ee.String(bandName);
        previousBand = ee.Image(previousBand);
        return previousBand.addBands(
          image.select(bandName)
            .rename(ee.String('classification_').cat(bandName.split('_').get(2)))
        );
      },
      ee.Image(image.select([actualBandNames.get(0)])
        .rename(ee.String('classification_').cat(ee.String(actualBandNames.get(0)).split('_').get(2))))
    );
  return ee.Image(singleClass);
}

/**
 * Applies exclusion areas to the stable pixel mask.
 * Exclusion areas can be loaded from a shapefile path or passed as drawn polygons.
 */
function excludeAreas(mask, image, shapePath, shapeName) {
  var exclusionRegions;
  var shapes = shapePath !== '' && shapeName !== '';

  if (shapes) {
    exclusionRegions = ee.FeatureCollection(shapePath + shapeName);
    Map.addLayer(exclusionRegions, {}, 'Shape exclusion', false);
  } else {
    exclusionRegions = null;
  }

  if (exclusionRegions !== null) {
    var setVersion = function(item) { return item.set('version', 1); };

    exclusionRegions = exclusionRegions
      .map(setVersion)
      .reduceToImage(['version'], ee.Reducer.first())
      .eq(1);

    var ImgNoExclusion = image.multiply(0);

    if (param.exclusion.noExcludeClass.length > 0) {
      param.exclusion.noExcludeClass.forEach(function(ele) {
        ImgNoExclusion = ImgNoExclusion.where(image.eq(ele), ele);
      });
    }

    mask = mask.where(exclusionRegions.eq(1), 0);
    mask = mask.where(ImgNoExclusion.gt(0), 1);
    mask = mask.mask(mask.gt(0));
    return mask;
  } else {
    return mask;
  }
}

/**
 * Remaps stable pixel values interactively using drawn polygon geometries.
 * Each polygon must have 'original' and 'new' properties defining the class mapping.
 */
function remapWithPolygons(stablePixels, polygons) {
  if (polygons.length > 0) {
    polygons.forEach(function(polygon) {
      var excluded = polygon.map(function(layer) {
        var area = stablePixels.clip(layer);
        var from = ee.String(layer.get('original')).split(',');
        var to = ee.String(layer.get('new')).split(',');

        from = from.map(function(item) { return ee.Number.parse(item); });
        to = to.map(function(item) { return ee.Number.parse(item); });

        if (param.exclusion.noExcludeClass.indexOf(from) === -1) {
          area.remap(from, to);
        }
        return area.remap(from, to);
      });

      excluded = ee.ImageCollection(excluded).mosaic();
      stablePixels = excluded.unmask(stablePixels).rename('reference');
    });
  }
  return stablePixels;
}

/**
 * Selects image bands, optionally excluding bands for specific years.
 */
function selectBands(image, years) {
  var bandNames = [];
  years.forEach(function(year) {
    bandNames.push('classification_' + year);
  });

  return ee.Image(
    ee.Algorithms.If(
      years.length === 0,
      image,
      image.select(image.bandNames().removeAll(bandNames))
    )
  );
}

/**
 * Generates the region of interest (ROI) based on the classification region vector and raster.
 */
function getRegion(regionPath, regionImagePath, regionId) {
  var region = ee.FeatureCollection(regionPath)
    .filter(ee.Filter.eq('id_regionc', param.regionId));

  var regionMask;
  if (param.regionType === 2) {
    regionMask = ee.Image(regionImagePath).eq(param.regionId).selfMask();
  } else {
    regionMask = ee.Image(regionImagePath).clip(region).gt(0).selfMask();
  }

  return {
    vector: region,
    rasterMask: regionMask
  };
}

/**
 * Retrieves and clips image mosaics to the region of interest.
 */
function getMosaic(regionObj, variables) {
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

  var mosaics_filtered = mergedMosaics.filterBounds(regionObj).map(function(img) {
    return img
      .clip(regionMosaics.filter(ee.Filter.eq('id_region', img.get('region_code'))))
      .clip(regionObj);
  });

  if (variables.length > 0) return mosaics_filtered.select(variables);
  else return mosaics_filtered;
}

/**
 * Extracts stable pixels across all years using consecutive-year agreement.
 */
function getStablePixels(image, classes) {
  var bandNames = image.bandNames(),
      images = [];

  classes.forEach(function(classId) {
    var previousBand = image.select([bandNames.get(0)]).eq(classId);

    var singleClass = ee.Image(
      bandNames.slice(1).iterate(
        function(bandName, previousBand) {
          bandName = ee.String(bandName);
          return image.select(bandName).eq(classId).multiply(previousBand);
        },
        previousBand
      )
    );

    singleClass = singleClass.updateMask(singleClass.eq(1)).multiply(classId);
    images.push(singleClass);
  });

  var allStable = ee.Image();
  for (var i = 0; i < classes.length; i++) allStable = allStable.blend(images[i]);
  return allStable;
}

function rangeBands(start, end) {
  var r = [];
  for (var i = start; i <= end; i++) r.push('classification_' + i);
  return r;
}

function getStablePixels2(image, classes, region) {
  var bandNames = rangeBands(1985, 2021);
  var count = bandNames.length;
  var result = image.select(0).multiply(0);
  var prevImg = image.select(count - 1);

  bandNames.forEach(function(band) {
    var tempImg = image.select(band);
    result = result.add(tempImg.eq(prevImg));
  });

  result = result.mask(result.gte(count - 1));
  result = result.where(prevImg.gt(0), prevImg).selfMask();

  return result;
}

/**
 * Adds stable pixel layers and mosaics to the map for visual inspection.
 */
var palette;
function addLayersToMap(stablePixels, stablePixelsEx, mosaics, originalImage) {
  palette = require('users/mapbiomas_caribe/public_repo_mbcolombia:mbcolombia-col3/modules/Palettes.js').get('ColombiaCol3');

  var region = originalImage.region;
  var image = ee.Image(originalImage.asset).updateMask(region.rasterMask);
  var bands;

  if (originalImage.years.length === 0) {
    bands = image.bandNames();
  } else {
    bands = ee.List([]);
    originalImage.years.forEach(function(year) {
      if (year < 2025) bands = bands.add('classification_' + year.toString());
    });
  }

  bands.evaluate(function(bandnames) {
    bandnames.forEach(function(bandname) {
      var year = parseInt(bandname.split('_')[1], 10);

      var mosaic = mosaics.filter(ee.Filter.eq('year', year)).mean();
      mosaic = ee.Image(ee.Algorithms.If(
        mosaic.bandNames().length().gt(0),
        mosaic.updateMask(region.rasterMask),
        mosaic
      ));

      Map.addLayer(mosaic, {bands: ['swir1_median', 'nir_median', 'red_median'], gain: [0.08, 0.06, 0.2]}, 'Mosaic Green ' + year, false);
      Map.addLayer(mosaic, {bands: ['nir_median', 'swir1_median', 'red_median'], gain: [0.06, 0.08, 0.2]}, 'Mosaic Red ' + year, false);

      Map.addLayer(
        image,
        {bands: bandname, min: 0, max: palette.length-1, palette: palette},
        bandname.toUpperCase().replace('CLASSIFICATION_', 'Classification '),
        false
      );
    });

    Map.addLayer(region.vector.style({fillColor: '00000066', color: 'FCBA03'}), {}, 'Region ' + param.regionId);
    Map.addLayer(stablePixels, {min: 0, max: palette.length-1, palette: palette}, 'Stable Pixels');
    Map.addLayer(stablePixelsEx, {min: 0, max: palette.length-1, palette: palette}, 'Stable Pixels Export', true);
  });
}

/**
 * Exports the stable pixels image to GEE Asset and Google Drive.
 */
function exportImage(image, imageName, imageId, region, driveFolder) {
  image = stablePixelsExport.mask(stablePixelsExport.neq(21));

  Export.image.toAsset({
    image: image.toInt8(),
    description: imageName,
    assetId: imageId,
    scale: 30,
    pyramidingPolicy: {'.default': 'mode'},
    maxPixels: 1e13,
    region: region.geometry().bounds()
  });

  if (driveFolder !== '' && driveFolder !== undefined) {
    Export.image.toDrive({
      image: image.toInt8(),
      description: imageName + '-DRIVE',
      folder: driveFolder,
      scale: 30,
      maxPixels: 1e13,
      region: region.geometry().bounds()
    });
  }
}

var Titulo = ui.Label('Class 18 - Step 2.1 Stable Pixels - Inclusion Areas', {
  stretch: 'horizontal',
  textAlign: 'center',
  fontWeight: 'bold',
  color: '#F15EE6',
  position: 'bottom-left',
  backgroundColor: 'black',
  fontSize: '3 px'
});

Map.add(Titulo);
Map.setOptions('HYBRID');


