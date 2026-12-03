/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 3 - CROSS-CUTTING: AGRICULTURE
 * STEP 04: SPATIAL FILTER
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Removes the salt-and-pepper effect: pixel groups smaller than a
 *                connection threshold are replaced with the focal mode.
 * @inputs        - Classification ImageCollection (clasificacion/)
 *                - Region vector (Regiones_agri_2024_c6)
 *                - Mosaic ImageCollections (paths.mosaics_col)
 * @outputs       - Earth Engine Asset: spatially filtered classification image
 *                  saved to clasificacion-ft/
 * ==============================================================================
 */

var param = {
  country: 'COLOMBIA',
  regionId: 30220,
  inputCollection: 'clasificacion',//clasificacion, clasificacion-ft
  inputVersion: '1',
  outputVersion: '2',
  minConnectedPixels: 10,
  years: [
    1985, 1986, 1987, 1988, 1989, 
    1990, 1991, 
    1992, 
    1993, 1994, 1995, 
    1996, 1997, 1998, 1999, 
    2000, 2001, 2002, 2003, 2004, 
    2005, 2006, 2007, 
    2008, 
    2009, 
    2010, 2011, 2012, 2013, 2014, 
    2015, 2016, 2017, 2018, 2019, 
    2020, 2021, 2022, 2023, 2024,
    2025
  ],
  yearsPreview: [2022],

};

// params
var country = param.country;
var regionId = param.regionId;
var cover = param.cover;
var inputVersion = param.inputVersion;
var outputVersion = param.outputVersion;
var yearsPreview = param.yearsPreview;
var inputCollection = param.inputCollection;
var optionalFilters = param.optionalFilters;
var min_connect_pixel = param.minConnectedPixels;
var eightConnected = true;
var years = param.years;


// inputs
var fullRegion = 'AGRICULTURA-'+ regionId+ '-' + country;

if(inputCollection=='clasificacion-ft'){
  fullRegion = 'AGRICULTURA-'+ country+ '-' + regionId;
}


//projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/clasificacion-ft/AGRICULTURA-30220-COLOMBIA-11

//projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/clasificacion-ft/AGRICULTURA-COLOMBIA-30220-11


var palette = require('users/raisgmb01/projects-mapbiomas:mapbiomas-colombia/collection-5/modules/Palettes.js').get('ColombiaCol1');
var inputDir = 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/' + inputCollection;



var classification = ee.Image(inputDir + '/' + fullRegion + '-' + inputVersion);
print(classification)

var image = classification;

print(image)

var paths = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-3/modules/CollectionDirectories.js').paths;


var regions = ee.FeatureCollection('projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/COLOMBIA/Regiones_agri_2024_c6')
              .filterMetadata("id_regionc","equals",param.regionId)
  
var regionsRaster = regions
  .map(function(item) { return item.set('version', 1) })
  .reduceToImage(['version'], ee.Reducer.first());


// mosaics
//// SE CARGAN LOS MOSAICOS 
var paths = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-3/modules/CollectionDirectories.js').paths;
var mosaicCollections = paths.mosaics_col.map(function(path){
  return ee.ImageCollection(path)
})
var mosaicCollections = mosaicCollections[0]
                        .merge(mosaicCollections[1])
                        .merge(mosaicCollections[2])
                        .merge(mosaicCollections[3])
                        .filter(ee.Filter.eq('country','COLOMBIA'))
                        
                        
var mosaics = getMosaic(paths, mosaicCollections,regions)
                         .select(['swir1_median', 'nir_median', 'red_median']);



// get band names list 
var bandNames = ee.List(
  years.map(function (year) {
    return 'classification_' + String(year);
  })
);


var classif = ee.Image();
var bandnameReg = image.bandNames();
var bands = bandnameReg.getInfo();
if(bands[0] === 'constant') {
  bands = bands.slice(1);
}


bands.forEach(function (bandName) {
  var imagey = image.select(bandName);
  var band0 = imagey.updateMask(imagey.unmask().neq(0));
  classif = classif.addBands(band0.rename(bandName));
});

image = classif.select(bands).unmask().updateMask(regionsRaster);


// generate a histogram dictionary of [bandNames, image.bandNames()]
var bandsOccurrence = ee.Dictionary(
    bandNames
      .cat(image.bandNames())
      .reduce(ee.Reducer.frequencyHistogram())
);

// insert a masked band 
var bandsDictionary = bandsOccurrence.map(function (key, value) {
  var output = ee.Image(
    ee.Algorithms.If(
      ee.Number(value).eq(2),
      image.select([key]),
      ee.Image(27).rename([key])
    )
  );
  
  return output.byte();
});


// convert dictionary to image
var allBandsImage = ee.Image(
  bandNames.iterate(
    function (band, image) {
      var newImage = ee.Image(bandsDictionary.get(ee.String(band)))
        .remap([0, 18], [27, 18], 27)
        .rename(ee.String(band));
      return ee.Image(image)
        .addBands(newImage)
        .updateMask(regionsRaster);
    },
    ee.Image().select()
  )
);

var class4FT = allBandsImage;

// spatial filter
var imageFilledConnected = class4FT.addBands(
  class4FT
    .connectedPixelCount(100, eightConnected)
    .rename(bandNames.map(
      function (band) { return ee.String(band).cat('_connected') }
    ))
);

var class_outTotal = ee.Image(0).updateMask(regionsRaster);

years.forEach(function(year){  
  var image = imageFilledConnected.select('classification_' + year);
  var connected = imageFilledConnected.select('classification_' + year + '_connected');
  
  var moda = image
    .focal_mode(1, 'square', 'pixels')
    .mask(connected.lte(min_connect_pixel));
    
  var class_out = image.blend(moda);
  
  class_outTotal = class_outTotal.addBands(class_out);
  
  return class_outTotal;
});

// visualizations
Map.setOptions('SATELLITE');

class_outTotal = class_outTotal
  .select(bandNames)
  .updateMask(regionsRaster);

var reprojected = class_outTotal.reproject({
  crs: 'EPSG:4326',
  scale: 30
});

yearsPreview.forEach(function(year) {
  var selector = 'classification_' + year;
  
  var vis = {
    'bands': [selector],
    'min': 0,
    'max': 50,
    'palette': palette,
    'format': 'png'
  };
  

  Map.addLayer(
    mosaics
      .filterMetadata('year', 'equals', year)
      .mosaic()
      .updateMask(regionsRaster), 
      {bands: ['swir1_median', 'nir_median', 'red_median'],
        gain: [0.08, 0.06, 0.2]},
    'Mosaico-' + year, false
  );
  
  Map.addLayer(
    class4FT.select(selector),
    vis,
    'ClasOriginal ' + year,
    false
  );

  Map.addLayer(
    reprojected.select(selector),
    vis,
    'ClasFiltrada ' + year,
    false
  );
  

  

});

// Exports
var outputDir = 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/clasificacion-ft/';
var imageName = 'AGRICULTURA-'+ country+ '-' + regionId+ '-'+ outputVersion;



class_outTotal = class_outTotal.select(bandNames)
  .set({
    code_region: regionId,
    pais: country,
    version: outputVersion,
    descripcion: 'filtro espacial',
    cover: cover
  });
  
print('INPUT: ' + fullRegion + '-' + inputVersion, image);
print('OUTPUT: ' + imageName, class_outTotal);

Export.image.toAsset({
  'image': class_outTotal,
  'description': imageName,
  'assetId': outputDir + imageName,
  'pyramidingPolicy': {
      '.default': 'mode'
  },
  'region': regions.geometry().bounds(),
  'scale': 30,
  'maxPixels': 1e13
});


var Titulo = ui.Label(' Agricultura - ID 18 - Filtro Espacial - Región '+regionId, {
    stretch: 'horizontal',
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: '10 px'});
    
Map.add(Titulo);


function getMosaic(paths, mosaicCollections, regionLayer) {
  var region_mosaics = ee.FeatureCollection(paths.regiones_mosaicos)

  var mosaics_filtered = mosaicCollections
                              .filterBounds(regionLayer)
                              .map(function(img){
                                return img.clip(region_mosaics.filter(ee.Filter.eq('id_region',img.get('region_code'))))
                                        .clip(regionLayer)
                              })
                              //.filter(ee.Filter.eq('region_code', Number(mosaicRegion)))
                              
  return mosaics_filtered
    
};
s