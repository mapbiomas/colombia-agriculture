/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 4 - CROSS-CUTTING: AGRICULTURE
 * STEP 04: GAP-FILL FILTER
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Fills the masked pixels of the classification time series with the
 *                nearest valid year, forward and then backward.
 * @inputs        - Classification ImageCollection (agri_class)
 *                - Region vector (agri_regiones)
 * @outputs       - Earth Engine Asset: gap-filled classification image (+ metadata)
 *                  saved to agri_filtros_c1
 * ==============================================================================
 */

// ==============================================================================================
// 1. PARÁMETROS DE CONFIGURACIÓN
// ==============================================================================================

var param = {
  regionId: 30201,
  country: 'COLOMBIA',
  year_view: [2024],
  version_input: 11,
  version_output: 3,
  transversal_id: 18,
  years_keep: [
    1985, 1986, 1987, 1988, 1989, 1990, 1991, /*1992,*/ 1993, 1994, 1995, 1996,
    1997, 1998, 1999, 2000, 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008,
    2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 
    2021, 2022, 2023, 2024, 2025
  ],
  years_exclusion:[
              1992,2020,2025
              ],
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
var output_ciclo1 = paths_directory.agri_filtros_c1;

// Funciones importadas
var getRegion = paths_functions.getRegion;
var getMosaic = paths_functions.getMosaic;
var all_years = paths_functions.all_years;

// Variables Globales
var regionId       = param.regionId;
var transversal_id = param.transversal_id;
var transversal_name = transversales[transversal_id];
var country          = param.country;
var years            = all_years;
var years_keep            = param.years_keep;
var yearsPreview          = param.year_view;
var regiones              = getRegion(_regions, '', regionId);
var regionsLayer          = regiones.vector;
var regionsRaster         = regiones.rasterMask;

// ==============================================================================================
// 3. PROCESAMIENTO
// ==============================================================================================

// 3.1. Carga de la clasificación de entrada
// ----------------------------------------------------------------------------------------------
var image_transversal;

if (param.inputVersion == 1 || param.inputVersion == 1) {
  image_transversal = ee.ImageCollection(result_class)
    .filter(ee.Filter.eq('region', regionId))
    .mosaic();
} else {
  image_transversal = ee.ImageCollection(output_ciclo1)
    .filter(ee.Filter.eq('code_region', regionId))
    .filter(ee.Filter.eq('version', param.version_input))
    .filter(ee.Filter.neq('descripcion', 'gapfill metadata'))
    .mosaic();
}
// print(image_transversal)
var image_ = image_transversal

var bandNamesExclude = ee.List(
  param.years_exclusion.map(
      function (year) {
          return 'classification_' + String(year);
      }
  )
).getInfo();

var bandNamesExclude_ = bandNamesExclude

var mosaics = getMosaic(regionsLayer)

var bandNames = ee.List(
  years.map(
    function (year) { return 'classification_' + year.toString() }
  )
);

// Inserta pixel 0 para mask
var classif = ee.Image();
var bandnameReg = image_.bandNames().getInfo();

var filtered_bands = bandnameReg.filter(function(band) {
  return bandNamesExclude.indexOf(band) === -1;
  // return band !== 'classification_1992';
});


filtered_bands.forEach(
  function (bandName) {
    var year = parseInt(bandName.split('_')[1], 10);
    
    var nodata = ee.Image(27);
    
    var mosaic =  mosaics.filter(ee.Filter.eq('year',year))
    
      // .filterMetadata('year', 'equals', year);
  
    var mosaicBand = mosaic
      .select('swir1_median')
      .mosaic()
      .updateMask(regionsRaster);
    
    nodata = nodata.updateMask(mosaicBand);
    
    var selected = image_.select(bandName);

    var newImage = ee.Image(0)
      .updateMask(regionsRaster)
      .where(nodata.eq(27), 27)
      .where(selected.eq(30).or(selected.eq(1)), 30);
    
    var band0 = newImage.updateMask(newImage.unmask().neq(0));

    classif = classif.addBands(band0.rename(bandName));
  }
);

image_ = classif.select(filtered_bands);

// generate a histogram dictionary of [bandNames, image.bandNames()]
var bandsOccurrence = ee.Dictionary(
  bandNames
    .cat(image_.bandNames())
    .reduce(ee.Reducer.frequencyHistogram())
);


// insert a masked band 
var bandsDictionary = bandsOccurrence.map(
  function (key, value) {
    return ee.Image(
      ee.Algorithms.If(
        ee.Number(value).eq(2),
        image_.select([key]).byte(),
        ee.Image().rename([key]).byte().updateMask(image_.select(0))
      )
    );
  }
);

// convert dictionary to image
var imageAllBands = ee.Image(
  bandNames.iterate(
    function (band, image) {
      return ee.Image(image).addBands(bandsDictionary.get(ee.String(band)));
    },
    ee.Image().select()
  )
);

// generate image pixel years
var imagePixelYear = ee.Image.constant(years)
    .updateMask(imageAllBands)
    .rename(bandNames);

var applyGapFill = paths_functions.applyGapFill_transversal

// apply the gap fill
var imageFilledtnt0 = applyGapFill(imageAllBands, bandNames);
var imageFilledYear = applyGapFill(imagePixelYear, bandNames);

/**
 * visualizations
 */
Map.setOptions('SATELLITE');

var keep_bands = years_keep.map(function (year) {
                                    return 'classification_' + year;
                                }
                            )
var image_keep = image_transversal.select(keep_bands)

imageFilledtnt0 = imageFilledtnt0.addBands(image_keep,keep_bands,true)

yearsPreview.forEach(function(year) {
  
  var selector = 'classification_' + year;
  var img_check = image_.select(selector).eq(30).selfMask().multiply(30)
  
  var imageFilledtnt0_check = imageFilledtnt0.select(selector).eq(30).selfMask().multiply(30)
  
  var mos = mosaics.filter(ee.Filter.eq('year', year))
                   .mosaic()
                   

  Map.addLayer(mos,
                  { bands: ['swir1_median', 'nir_median', 'red_median'],
                  gain: [0.08, 0.06, 0.2] }, 
                  'Mosaic' + year); 

  Map.addLayer(
    image_,
    {
      'bands': [selector],
      'min': 0,
      'max': palette.length - 1,
      'palette': palette,
      'format': 'png'
    },
    'Clas Original ' + year,
    false
  );
  
  Map.addLayer(
    imageFilledtnt0,
    {
      'bands': [selector],
      'min': 0,
      'max': palette.length - 1,
      'palette': palette,
      'format': 'png'
    },
    'Clas Filtrada ' + year
  );
  
});


var name_output = transversal_name+'-'+country+'-'+regionId+'-'+param.version_output;
/**
  * Export images to asset
  */
imageFilledtnt0 = imageFilledtnt0.select(bandNames)
  .set({
    code_region: regionId,
    pais: country,
    version: param.version_output,
    descripcion: 'gapfill',
    cover: transversal_name
  });
  
print('INPUT: ', image_);
print('OUTPUT: ', imageFilledtnt0);

Export.image.toAsset({
  image: imageFilledtnt0,
  description: name_output,
  assetId:  output_ciclo1 +'/'+ name_output,
  pyramidingPolicy: { '.default': 'mode' },
  region: regionsLayer.geometry().bounds(),
  scale: 30,
  maxPixels: 1e13
});

Export.image.toAsset({
    'image': imageFilledYear
        .set('code_region', regionId)
        .set('pais', country)
        .set('version',  param.version_output)
        .set('descripcion', 'gapfill metadata')
        .set('paso', 'S04-1'),
    'description': name_output+'-metadata',
    'assetId': output_ciclo1 +'/'+ name_output + '-metadata',
    'pyramidingPolicy': {
        '.default': 'mode'
    },
    'region': regionsLayer.geometry().bounds(),
    'scale': 30,
    'maxPixels': 1e13
});