/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 4 - CROSS-CUTTING: AGRICULTURE
 * STEP 04: TEMPORAL FILTER
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Applies a temporal filter to the classification time series to
 *                remove isolated year-to-year class changes.
 * @inputs        - Classification ImageCollection (agri_class)
 *                - Region vector (agri_regiones)
 * @outputs       - Earth Engine Asset: temporally filtered classification image
 *                  saved to agri_filtros_c1
 *                - Drive exports: image and area statistics (optional)
 * ==============================================================================
 */

// ==============================================================================================
// 1. PARÁMETROS DE CONFIGURACIÓN
// ==============================================================================================
var param = { 
    regionId: 30201,  //Region de Clasificacion 
    country: 'COLOMBIA', 
    year: 2023,  // Solo visualizacion
    transversal_id:18,
    version_input: 11, // revisar version de input de clasificacion 
    version_output: 2,
    exportOpcion: {   // Opciones para exportar
      DriveFolder: 'FILTROS-TRANSVERSALES',  // carpeta a exportar archivo drive
      exportClasifToDrive:  false, // exporta clasificaciones a drive (true or false)
      exportEstadistica: false, // Exporta Areas (true or false)
    },
    exclusion:{  // Indicar en la lista las clases y años a excluir en el filtro
      clases : [],  //lista de clases a excluir en todos los años
      years  : [],  //lista de años a excluir con todas la clases
    }
};
 

//---------------------ORDEN DE PRIORIDAD DE EJECUCIÓN-----------------------
// Ejemplo si se pasa 3  caso: FF NV FF NV FF NV FF =  FF FF FF FF FF FF FF   La prioridad de mantener la clase será la clase a pasar primero
var ordem_exec_first =  [27];              //Filtro de primer año
var ordem_exec_last =   [18];                               //Filtro de ultimo año
var ordem_exec_middle = [18,27,18,27];  //Filtro de años intermedios

//--------------------------------------------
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

// Funciones filtro temporal
var mask3first   = paths_functions.mask3first_optimized
var mask3last    = paths_functions.mask3last_optimized
var window3years = paths_functions.window3years_optimized
var window4years = paths_functions.window4years_optimized
var window5years = paths_functions.window5years_optimized


// Variables Globales
var regionId       = param.regionId;
var transversal_id = param.transversal_id;
var transversal_name = transversales[transversal_id];
var country          = param.country;
var years            = all_years;
var yearsPreview          = param.year_view;
var regiones              = getRegion(_regions, '', regionId);
var regionsLayer          = regiones.vector;
var regionsRaster         = regiones.rasterMask;

var mosaic = getMosaic(regionsLayer)
                  .select(['swir1_median', 'nir_median', 'red_median']);
            
Map.addLayer(
            mosaic.mosaic(), 
            {
              bands: ['swir1_median', 'nir_median', 'red_median'],
              min: 200,
              max: 5000
              // gain: [0.08, 0.06, 0.2]
            }, 
            'MOSAICO ' + param.year,
            false
          );
          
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
         
var Clasificacion_TD = image_transversal  
                      
print('imagen original',image_transversal)

//-----
var yearsS = [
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
    2025, 2026];

// get band names list 
var bandNames = ee.List(
    years.map(
        function (year) {
            return 'classification_' + String(year);
        }
    )
);
var bandNamesExclude = ee.List(
    param.exclusion.years.map(
        function (year) {
            return 'classification_' + String(year);
        }
    )
);


// generate a histogram dictionary of [bandNames, image.bandNames()]
var bandsOccurrence = ee.Dictionary(
    bandNames.cat(Clasificacion_TD.bandNames()).reduce(ee.Reducer.frequencyHistogram())
);

print('bandsOccurrence',bandsOccurrence);

// insert a masked band 
var bandsDictionary = bandsOccurrence.map(
    function (key, value) {
        return ee.Image(
            ee.Algorithms.If(
                ee.Number(value).eq(2),
                Clasificacion_TD.select([key]).byte(),
                ee.Image().rename([key]).byte().updateMask(Clasificacion_TD.select(0))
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
Clasificacion_TD = imageAllBands

//--- inserta pixel 0 en vez de mask---
var classif = ee.Image();

bandNames.getInfo().forEach(
  function (bandNames) {
    var image = Clasificacion_TD.select(bandNames)
    var band0 = ee.Image(0).updateMask(regionsRaster)
    band0 = band0.where(image.gte(0),image)
    classif = classif.addBands(band0.rename(bandNames))
  }
)

Clasificacion_TD = classif.select(bandNames).selfMask();

var filtered = Clasificacion_TD

for (var i_class=0;i_class<ordem_exec_first.length; i_class++){  
  var id_class = ordem_exec_first[i_class]; 
  filtered = mask3first(id_class, filtered)
}

for (var i_class=0;i_class<ordem_exec_last.length; i_class++){  
  var id_class = ordem_exec_last[i_class]; 
  filtered = mask3last(id_class, filtered)
}

for (var i_class=0;i_class<ordem_exec_middle.length; i_class++){  
  var id_class = ordem_exec_middle[i_class]; 
  filtered = window3years(filtered, id_class)
}

for (var i_class=0;i_class<ordem_exec_middle.length; i_class++){  
  var id_class = ordem_exec_middle[i_class]; 
  filtered = window4years(filtered, id_class)
  filtered = window5years(filtered, id_class)
}

for (var i_class=0;i_class<ordem_exec_middle.length; i_class++){  
  var id_class = ordem_exec_middle[i_class]; 
  filtered = window3years(filtered, id_class)
}

var classif_FT = filtered.select(bandNames)

// Excluir clase y años 
// Year Exclude
if(param.exclusion.years.length > 0){
  var yearExlud = Clasificacion_TD.select(bandNamesExclude);  //addbands
  classif_FT    =  classif_FT.addBands(yearExlud,null,true); // Remplaza las clases a no modificar
  print('Años excluidos en el Filtro temporal', param.exclusion.years);
}
  
filtered =classif_FT.select(bandNames)
                    .updateMask(regionsRaster);

var vis = {
    'bands': 'classification_'+param.year,
    'min': 0,
    'max': palette.length -1 ,
    'palette': palette
};


Map.addLayer(Clasificacion_TD, vis, 'original'+param.year);

Map.addLayer(filtered, vis, 'filtered'+param.year);

filtered = filtered
                .set({
                  code_region: regionId,
                  pais: country,
                  version: param.version_output,
                  descripcion: 'temporal',
                  cover: transversal_name
                });                    
                    
print('filtered',filtered)

var name_output = transversal_name+'-'+country+'-'+regionId+'-'+param.version_output;
/**
  * Export images to asset
*/
print('INPUT: ', image_transversal);
print('OUTPUT: ', filtered);

Export.image.toAsset({
  image: filtered,
  description: name_output,
  assetId:  output_ciclo1 +'/'+ name_output,
  pyramidingPolicy: { '.default': 'mode' },
  region: regionsLayer.geometry().bounds(),
  scale: 30,
  maxPixels: 1e13
});

// Exportar a Google Drive
if(param.exportOpcion.exportClasifToDrive){
  Export.image.toDrive({
    image: filtered.toInt8(),
    description: 'DRIVE-' + name_output,
    folder: param.exportOpcion.DriveFolder,
    scale: 30,
    maxPixels: 1e13,
    region: regionsLayer.geometry().bounds()
  });
}
  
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
  
      
      // Calcular áreas para cada clase cobertura
      var covers = classIds.map(function(classId) {
  
        classId = ee.Number(classId).int8();
      
        var yearCoverImage = yearImage.eq(classId),
            coverArea = yearCoverImage.multiply(pixelArea).divide(1e6);
        
        return coverArea.reduceRegion(reducer).get(band);
  
      }).add(year);
  
    
      // Generar la lista de keys para el diccionario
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
  
      
      // Crear la lista de features para cada año, sin geometrías
      var dict = ee.Dictionary.fromLists(keys, covers);
  
      yearsAreas.push( ee.Feature(null, dict) );
      
    });
    
    
    yearsAreas = ee.FeatureCollection(yearsAreas);
  
    
    Export.table.toDrive({
      collection: yearsAreas,
      description: 'ESTADISTICAS-'+name_output,
      fileFormat: 'CSV',
      folder: 'FILTROS-TRANSVERSALES'
    });
      
  });
  
}

// Generar estadísticas de cobertura
if(param.exportOpcion.exportEstadistica){
  getAreas(filtered, regionsLayer)
}
// };