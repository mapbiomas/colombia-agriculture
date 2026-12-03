/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 4 - CROSS-CUTTING: AGRICULTURE
 * STEP 04: SPATIAL FILTER
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Removes the salt-and-pepper effect: pixel groups smaller than a
 *                connection threshold are replaced with the focal mode.
 * @inputs        - Classification ImageCollection (agri_class)
 *                - Region vector (agri_regiones)
 * @outputs       - Earth Engine Asset: spatially filtered classification image
 *                  saved to agri_filtros_c1
 *                - Drive exports: image and area statistics (optional)
 * ==============================================================================
 */

// ==============================================================================================
// 1. PARÁMETROS DE CONFIGURACIÓN
// ==============================================================================================

var param = {
  regionId: 30201,
  country: 'COLOMBIA',
  year_view: [2023], // Años para visualización
  version_input: 11,
  version_output: 5,
  transversal_id: 18,
  
  // Parámetros del Filtro Espacial
  minConnectedPixels: 5, // Mínimo de píxeles conectados para mantener la clase
  eightConnected: true,  // true = 8 vecinos (Rey), false = 4 vecinos (Torre)
  
  years_exclusion: [],   // Años a excluir (si aplica)
  
  exportOpcion: {
      DriveFolder: 'FILTROS-TRANSVERSALES',
      exportClasifToDrive: false,
      exportEstadistica: false,
  }
};

var transversales = {
  15: 'PASTOS',
  18: 'AGRICULTURA',
  24: 'URBANO',
  30: 'MINERIA',
  27: 'NO OBSERVADO'
};

// ==============================================================================================
// 2. IMPORTACIÓN DE MÓDULOS Y DEFINICIÓN DE VARIABLES
// ==============================================================================================

// Directorios y Funciones
var paths_directory = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/CollectionDirectories.js').paths;
var paths_functions = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/CollectionFunctions.js');
var palette = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/Palettes.js').get('colombiaCol4');

// Rutas de assets
var _regions      = paths_directory.agri_regiones;
var result_class  = paths_directory.agri_class;
var output_ciclo1 = paths_directory.agri_filtros_c1;

// Funciones importadas generales
var getRegion = paths_functions.getRegion;
var getMosaic = paths_functions.getMosaic;
var all_years = paths_functions.all_years; 

// Variables Globales
var regionId          = param.regionId;
var transversal_id    = param.transversal_id;
var transversal_name  = transversales[transversal_id];
var country           = param.country;
var yearsPreview      = param.year_view;
var years_exclusion   = param.years_exclusion;
var version_input     = param.version_input;
var years             = all_years; // Usamos todos los años por defecto
var min_connect_pixel = param.minConnectedPixels;
var eightConnected    = param.eightConnected;

var regions           = getRegion(_regions, '', regionId);
var regionsLayer      = regions.vector;
var regionsRaster     = regions.rasterMask;

// Mosaicos para preprocesamiento y visualización
var mosaics = getMosaic(regionsLayer);

// ==============================================================================================
// 3. PROCESAMIENTO
// ==============================================================================================

// 3.1. Carga de la clasificación de entrada
// ----------------------------------------------------------------------------------------------
var image_transversal;

if (param.version_input == 1) { 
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

print('INPUT (Imagen Original): ', image_transversal);
var image_ = image_transversal;

// 3.2. Preparación de Bandas y Máscaras
// ----------------------------------------------------------------------------------------------
var bandNames = ee.List(
  years.map(function (year) {
    return 'classification_' + String(year);
  })
);

var classif = ee.Image();
var bandnameReg = image_.bandNames();
var bands = bandnameReg.getInfo();

if(bands[0] === 'constant') {
  bands = bands.slice(1);
}

bands.forEach(function (bandName) {
  var imagey = image_.select(bandName);
  // Asegura que no queden valores nulos inadvertidos
  var band0 = imagey.updateMask(imagey.unmask().neq(0));
  classif = classif.addBands(band0.rename(bandName));
});

image_ = classif.select(bands).unmask().updateMask(regionsRaster);

// Generar histograma para validar consistencia de bandas
var bandsOccurrence = ee.Dictionary(
    bandNames
      .cat(image_.bandNames())
      .reduce(ee.Reducer.frequencyHistogram())
);

// Insertar banda enmascarada (27) si falta alguna banda
var bandsDictionary = bandsOccurrence.map(function (key, value) {
  var output = ee.Image(
    ee.Algorithms.If(
      ee.Number(value).eq(2),
      image_.select([key]),
      ee.Image(27).rename([key])
    )
  );
  return output.byte();
});

// Convertir diccionario a imagen y asegurar remapeo de 0 a 27
var allBandsImage = ee.Image(
  bandNames.iterate(
    function (band, image) {
      var newImage = ee.Image(bandsDictionary.get(ee.String(band)))
        .remap([0, transversal_id], [27, transversal_id], 27)
        .rename(ee.String(band));
      return ee.Image(image)
        .addBands(newImage)
        .updateMask(regionsRaster);
    },
    ee.Image().select()
  )
);

var class4FT = allBandsImage;

// 3.3. Lógica del Filtro Espacial (Connected Components)
// ----------------------------------------------------------------------------------------------

// Calcular conectividad para todas las bandas
var imageFilledConnected = class4FT.addBands(
  class4FT
    .connectedPixelCount(100, eightConnected)
    .rename(bandNames.map(
      function (band) { return ee.String(band).cat('_connected') }
    ))
);

var class_outTotal = ee.Image(0).updateMask(regionsRaster);

// Iterar sobre los años para aplicar reemplazo por moda focal
years.forEach(function(year){  
  var image = imageFilledConnected.select('classification_' + year);
  var connected = imageFilledConnected.select('classification_' + year + '_connected');
  
  // Calcular moda focal
  var moda = image
    .focal_mode(1, 'square', 'pixels')
    .mask(connected.lte(min_connect_pixel)); // Solo aplicar donde la conexión es baja
    
  // Mezclar: imagen original de fondo, moda superpuesta
  var class_out = image.blend(moda);
  
  class_outTotal = class_outTotal.addBands(class_out);
});

class_outTotal = class_outTotal
  .select(bandNames)
  .updateMask(regionsRaster);

// ==============================================================================================
// 4. VISUALIZACIÓN
// ==============================================================================================

Map.setOptions('SATELLITE');

var reprojected = class_outTotal.reproject({
  crs: 'EPSG:4326',
  scale: 30
});

var vis = {
  'min': 0,
  'max': palette.length -1 ,
  'palette': palette,
  'format': 'png'
};
  
yearsPreview.forEach(function(year) {
  var selector = 'classification_' + year;
  
  var year_mosaic = mosaics
                      .filter(ee.Filter.eq('year', year))
                      .mosaic();

  Map.addLayer(
    year_mosaic, 
      {bands: ['swir1_median', 'nir_median', 'red_median'],
        gain: [0.08, 0.06, 0.2]},
    'Mosaico-' + year, false
  );
  
  Map.addLayer(
    class4FT.select(selector),
    vis,
    'Clas Original ' + year,
    false
  );

  Map.addLayer(
    reprojected.select(selector),
    vis,
    'Clas Filtrada (Espacial) ' + year,
    false
  );

});

// Agregar Título al Mapa (UI)
var Titulo = ui.Label(transversal_name + '- Filtro Espacial ciclo 1- Región ' + regionId, {
    stretch: 'horizontal',
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: '10 px'
});
    
Map.add(Titulo);

// ==============================================================================================
// 5. EXPORTACIÓN
// ==============================================================================================

var name_output = transversal_name + '-' + country + '-' + regionId + '-' + param.version_output;

// Configurar metadatos
class_outTotal = class_outTotal
    .set({
      code_region: regionId,
      pais: country,
      version: param.version_output,
      descripcion: 'espacial',
      cover: transversal_name
    }); 

print('OUTPUT (Espacial Result): ', class_outTotal);

// Exportar a Asset
Export.image.toAsset({
  image: class_outTotal,
  description: name_output,
  assetId:  output_ciclo1 + '/' + name_output,
  pyramidingPolicy: { '.default': 'mode' },
  region: regionsLayer.geometry().bounds(),
  scale: 30,
  maxPixels: 1e13
});

// Exportar a Google Drive (Opcional)
if(param.exportOpcion.exportClasifToDrive){
  Export.image.toDrive({
    image: class_outTotal.toInt8(),
    description: 'DRIVE-' + name_output,
    folder: param.exportOpcion.DriveFolder,
    scale: 30,
    maxPixels: 1e13,
    region: regionsLayer.geometry().bounds()
  });
}

// ----------------------------------------------------------------------------------------------
// Funciones Auxiliares de Exportación
// ----------------------------------------------------------------------------------------------

/**
 * Función para generar las estadísticas de cobertura por año y clase
 */
function getAreas(image, region) {

  var pixelArea = ee.Image.pixelArea();
  
  var reducer = {
    reducer: ee.Reducer.sum(),
    geometry: region.geometry(),
    scale: 30,
    maxPixels: 1e13
  };
  
  var bandNames = image.bandNames();
  var classIds = ee.List.sequence(0, 34);
  
  bandNames.evaluate( function(bands, error) {
    if(error) print(error.message);
    var yearsAreas = [];
  
    bands.forEach(function(band) {
      var year = ee.String(band).split('_').get(1),
          yearImage = image.select([band]);
      
      var covers = classIds.map(function(classId) {
        classId = ee.Number(classId).int8();
        var yearCoverImage = yearImage.eq(classId),
            coverArea = yearCoverImage.multiply(pixelArea).divide(1e6);
        return coverArea.reduceRegion(reducer).get(band);
      }).add(year);
  
      var keys = classIds.map(function(item) {
        item = ee.Number(item).int8();
        var stringItem = ee.String(item);
        stringItem = ee.Algorithms.If(
          item.lt(10),
          ee.String('ID0').cat(stringItem),
          ee.String('ID').cat(stringItem)
        );
        return ee.String(stringItem);
      }).add('year');
      
      var dict = ee.Dictionary.fromLists(keys, covers);
      yearsAreas.push( ee.Feature(null, dict) );
    });
    
    yearsAreas = ee.FeatureCollection(yearsAreas);
    
    Export.table.toDrive({
      collection: yearsAreas,
      description: 'ESTADISTICAS-' + name_output,
      fileFormat: 'CSV',
      folder: param.exportOpcion.DriveFolder
    });
  });
}

// Generar estadísticas de cobertura (Si está activo en param)
if(param.exportOpcion.exportEstadistica){
  getAreas(class_outTotal, regionsLayer);
}