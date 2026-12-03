/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 4 - CROSS-CUTTING: AGRICULTURE
 * STEP 04: FREQUENCY FILTER (CLASS 18)
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Applies a frequency filter to stabilize Class 18 across the time
 *                series: pixels classified as Class 18 in more than the majority
 *                percentage of years are stabilized. Supports year exclusions,
 *                spatial area restrictions and polygon-based class remapping.
 * @inputs        - Classification ImageCollection (agri_class)
 *                - Region vector (agri_regiones)
 * @outputs       - Earth Engine Asset: filtered classification image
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
  version_input: 2,
  version_output: 6,
  transversal_id: 18,
  years_exclusion: [], // Años a excluir del cálculo de frecuencia
  
  // Parámetros específicos de Frecuencia y Ajuste Espacial
  remaps: [
    remap_to_27
  ],
  applyArea: apply_area, 
  
  // Frecuencia de la presencia de la clase (1-100).
  majorityPercent: 15,
  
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
var remapWithPolygonsTransversal = paths_functions.remapWithPolygonsTransversal;

// Variables Globales
var regionId         = param.regionId;
var transversal_id   = param.transversal_id;
var transversal_name = transversales[transversal_id];
var country          = param.country;
var majorityPercent  = param.majorityPercent;
var yearsPreview     = param.year_view;
var remap            = param.remaps;
var years_exclusion  = param.years_exclusion;
var version_input    = param.version_input;
var applyArea        = param.applyArea || null;
var years            = all_years; // Usamos todos los años por defecto

var regions          = getRegion(_regions, '', regionId);
var regionsLayer     = regions.vector;
var regionsRaster    = regions.rasterMask;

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

// 3.2. Preparación de Bandas y Normalización (Mask setup)
// ----------------------------------------------------------------------------------------------
var bandnameReg = image_.bandNames();
var bands = bandnameReg.getInfo();
var classif = ee.Image(0);

var bandNames = ee.List(
  years.map(function (year) {
    return 'classification_' + String(year);
  })
);

if(bands[0] === 'constant') bands = bands.slice(1);

bands.forEach(function (bandName) {
    var year = parseInt(bandName.split('_')[1], 10);
    var nodata = ee.Image(27);

    var mosaic = mosaics.filterMetadata('year', 'equals', year);
    var mosaicBand = mosaic
      .select('swir1_median')
      .mosaic()
      .updateMask(regionsRaster);
    
    if(version_input === 1) nodata = nodata.updateMask(mosaicBand);

    var newImage = ee.Image(0)
      .updateMask(regionsRaster)
      .where(nodata.eq(27), 27)
      .where(
        image_.select(bandName).eq(transversal_id), transversal_id
      );
    
    var band0 = newImage.updateMask(newImage.unmask().neq(0));

    classif = classif.addBands(band0.rename(bandName));
});

image_ = classif.select(bandnameReg);

// Generar histograma y diccionario de bandas
var bandsOccurrence = ee.Dictionary(
    bandNames.cat(image_.bandNames()).reduce(ee.Reducer.frequencyHistogram())
);

var bandsDictionary = bandsOccurrence.map(function (key, value) {
    return ee.Image(
      ee.Algorithms.If(
        ee.Number(value).eq(2),
        image_.select([key]).byte(),
        ee.Image().rename([key]).byte().updateMask(image_.select(0))
      )
    );
});

// Convertir diccionario a imagen completa (imageAllBands)
var imageAllBands = ee.Image(
  bandNames.iterate(function (band, image) {
      return ee.Image(image).addBands(bandsDictionary.get(ee.String(band)));
    },
    ee.Image().select()
  )
);

// 3.3. Lógica del Filtro de Frecuencia
// ----------------------------------------------------------------------------------------------
var frequencyFilter = function(inputImage){
  var bands = inputImage.bandNames();
  var mainImage = inputImage;
  
  // Excluir años si es necesario
  if(years_exclusion && years_exclusion.length > 0) {
    var excludedBands = years_exclusion.map(function(yr) {
      return 'classification_' + yr;
    });
    
    // bands = bands.removeAll(excludedBands);
    // inputImage = inputImage.select(bands);
    print('EXCLUDED YEARS: ', years_exclusion);
  }
    
  // Calcular porcentaje de frecuencia
  var usedBands = bands.size().getInfo();
  
  var frequency = inputImage.eq(transversal_id)
                      .reduce('sum')
                      .divide(bands.size())
                      .multiply(100);

  // Crear mapa de la clase basado en freq > majorityPercent 
  var wetlandMap = ee.Image(0).where(frequency.gt(majorityPercent), transversal_id);
  wetlandMap = wetlandMap.updateMask(wetlandMap.neq(0));
  
  // Aplicar máscara de frecuencia sobre la imagen multibanda
  var filtered = inputImage.where(wetlandMap, wetlandMap);
  
  // Reincorporar años excluidos
  if(years_exclusion && years_exclusion.length > 0) {
    filtered = filtered
      // .addBands(mainImage.select(excludedBands))
      // .select(mainImage.bandNames());
      .addBands(image_.select(excludedBands),excludedBands,true)
  }
  
  // Visualizar la frecuencia (Auxiliar)
  Map.addLayer(
    frequency,
    {
      min: 0,
      max: 100,
      palette: 'dadada,ff6f2b,97cbff,3590ff,230aff'
    },
    'Frequency of '+ transversal_id +' (' + usedBands + ' bands)',
    false
  );
  
  return filtered;
};

// 3.4. Implementación y Post-Procesamiento (Area & Remap)
// ----------------------------------------------------------------------------------------------
var inputImage = imageAllBands;
var filtered, original;

// Aplicar Filtro Frecuencia
if(version_input === 1) {
  filtered = frequencyFilter(inputImage);
  original = inputImage;
} else {
  filtered = frequencyFilter(image_transversal);
  original = image_transversal;
}

// Consolidar: Donde el input tenga datos (gte 1), usar el filtrado
filtered = inputImage
              .select(bandNames)
              .where(inputImage.gte(1), filtered);

// A. Ajuste por Área Específica (ApplyArea)
if(applyArea) {
  if(applyArea.size().getInfo() > 0) {
    var geomR = ee.Image().paint(applyArea, 1);
    var filtergeom = filtered.mask(geomR).selfMask();
    
    // Lógica específica de forzado
    filtered = original.where(filtergeom.and(filtered.eq(18)), 27);
    filtered = filtered.where(filtergeom, filtergeom);
  }
}

// B. Ajuste por Polígonos (Remap)
if(remap && remap.length > 0) {
  var bands_remap = filtered.bandNames();

  var remaped = bands_remap.map(function(band) {
    var year_band = ee.Number(ee.String(band).slice(-4));
    var selected = filtered.select([band]);
    return remapWithPolygonsTransversal(selected, remap, year_band).rename([band]);
  });
  
  filtered = ee.ImageCollection(remaped)
    .toBands()
    .rename(bands_remap);
}

// ==============================================================================================
// 4. VISUALIZACIÓN
// ==============================================================================================

Map.setOptions('SATELLITE');

yearsPreview.forEach(function(year){
  // 1. Mosaico
  var mosaic_year = mosaics
                      .filter(ee.Filter.eq('year', year))
                      .mosaic();
                      
  Map.addLayer(
    mosaic_year, 
      {
        'bands': ['swir1_median', 'nir_median', 'red_median'],
        'gain': [0.08, 0.06, 0.08],
        'gamma': 0.65
      },
    'Mosaico Año ' + year, false
  ); 
  
  // 2. Clasificación Original
  var original_check = original
                          .eq(transversal_id)
                          .selfMask()
                          .multiply(transversal_id)
                          .updateMask(regionsRaster);
  
  Map.addLayer(
    original_check,
    {
      'bands': ['classification_' + year],
      'min': 0,
      'max': palette.length -1 ,
      'palette': palette,
    },
    'Clas Original ' + year,
    false
  );  
  
  // 3. Clasificación Filtrada
  var filtered_check = filtered
                          .eq(transversal_id)
                          .selfMask()
                          .multiply(transversal_id)
                          .updateMask(regionsRaster);
  
  Map.addLayer(
    filtered_check,
    {
      'bands': ['classification_' + year],
      'min': 0,
      'max': palette.length -1 ,
      'palette': palette,
    },
    'Clas Filtrada (Frecuencia) ' + year
  );
  
}); 

// Visualizar límite de región
Map.addLayer(
  regionsLayer.style({ "color": "ffffff", "fillColor": "ff000000" }),
  {},
  'Región'
);

// ==============================================================================================
// 5. EXPORTACIÓN
// ==============================================================================================

var name_output = transversal_name + '-' + country + '-' + regionId + '-' + param.version_output;

// Configurar metadatos
filtered = filtered
    .set({
      code_region: regionId,
      pais: country,
      version: param.version_output,
      descripcion: 'frecuencia ajustado - ' + transversal_id,
      cover: transversal_name
    }); 

print('OUTPUT (Frecuencia Result): ', filtered);

// Exportar a Asset
Export.image.toAsset({
  image: filtered,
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
    image: filtered.toInt8(),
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
  getAreas(filtered, regionsLayer);
}


// /**
// * Functions
// */
 
// function FirstYearContinuityClass (year, previousImage2) {
//   var currentImage = FirstYear_Select.select(ee.Number(year).subtract(t0));
//   previousImage2 = ee.Image(previousImage2);

//   var num = ee.Number(year).subtract(t0);
//   currentImage = currentImage.where(previousImage2.select(num).eq(0), 0);
  
//   return ee.Image(previousImage2).addBands(currentImage);
// }


// function LastYearContinuityClass (year, previousImage2) {
//   var currentImage = LastYear_Select_rev.select(ee.Number(year).subtract(t0));
//   previousImage2 = ee.Image(previousImage2);
  
//   var num = ee.Number(year).subtract(t0);
//   currentImage = currentImage.where(previousImage2.select(num).eq(0), 0);
  
//   return ee.Image(previousImage2).addBands(currentImage);
// }




// var Titulo = ui.Label('Pastos - ID 15 - Filtro de Frecuencia Ajustado ciclo 2- Región '+regionId, {
//     stretch: 'horizontal',
//     textAlign: 'center',
//     fontWeight: 'bold',
//     fontSize: '10 px'});
    
// Map.add(Titulo);