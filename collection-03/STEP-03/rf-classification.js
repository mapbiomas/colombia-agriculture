/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 3 - CROSS-CUTTING: AGRICULTURE
 * STEP 03: RANDOM FOREST CLASSIFICATION
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Trains a Random Forest classifier with the Step 2 samples, analyses
 *                variable importance and classifies the annual mosaics. Supports
 *                additional samples, a modifiable time period and mask geometries.
 * @inputs        - Region vector (Regiones_agri_2024_c6)
 *                - Step 2 training samples
 *                - Mosaic ImageCollections (paths.mosaics_col)
 * @outputs       - Earth Engine Asset: classified multiband image
 *                  saved to AGRICULTURE/clasificacion/
 *                - Drive export: classified image (optional)
 * ==============================================================================
 */

   
/**  
 * PARAMETROS DE USUARIO:
 * Ajuste los parámetros a continuacón para generar la imagen de pixeles estables correspondiente
 * M3v2 - mosaicos migrados a una sola colección..
 * ----------------------------------------------------------------------------------------------
 */ 
var GeometriaMascara01 = ee.FeatureCollection([]) //  esta geometria permite enmascarar el proceso de clasificación 
var GeometriaMascara02 = ee.FeatureCollection([])
// Solamente colocar la dirección completa del asset de geometria ej. ee.FeatureCollection('miasset/geomtria')

 
var param = {
  pais:'COLOMBIA',
  regionId: 30206,
  samples_start_end:[1985,2025],
  trees: 60,               // Numero de Arboles
  tileScale:16,             // Si sale problemas de memoria subir a 2, 3 o 4
  NoMosaicYear:[],         // En este apartado especificar qué años no se encuentran mosaicos, para que no genere error: Image.select: Pattern 
  variables: [
    // top 40 
    'altitude',
    'slope',
    'ndsi_median',
    'gli_min',
    'ndsi_min',
    'gli_median',
    'gli_dry',
    'mndwi_median',
    'ndwi_mcfeeters_median',
    'nuaci_median',
    'hand30_5000',
    'savi_median',
    'gli_max',
    'hand30_100',
    'evi2_median',
    'ndvi_median',
    'mndwi_wet',
    'evi2_dry',
    'savi_dry',
    'swir1_wet_qmo',
    'shade_median',
    'hand90_1000',
    'hand30_1000',
    'mndwi_max',
    'ndvi_dry',
    'mndwi_dry',
    'ndvi_amp',
    'ndmir_stdDev',
    'green_median',
    'swir1_wet',
    'nir_median',
    'swir1_wet_min',
    'evi2_amp',
    'savi_wet',
    'swir1_min',
    'green_min',
    'green_wet_qmo',
    'ndvi_wet',
    'blue_median',
    'nir_dry'
  ],
  //AssetMaskRaster:'projects/mapbiomas-raisg/MUESTRAS/PERU/COLECCION5/TRANSVERSALES/AGRICULTURA/mask_mos_agri_peru', // Ingresar la dirección del asset de la imagen Raster que se utilizará para enmascarar
  //AssetMaskRaster:'projects/mapbiomas-raisg/MUESTRAS/ECUADOR/COLECCION5/TRANSVERSALES/AGRICULTURA/mask_mos_agri_ecuador', // Ingresar la dirección del asset de la imagen Raster que se utilizará para enmascarar 
  AssetMaskRaster:'',
  // projects/mapbiomas-raisg/DATOS_AUXILIARES/RASTERS/COLOMBIA/CultivosConsolidados2022
  // projects/mapbiomas-raisg/DATOS_AUXILIARES/RASTERS/COLOMBIA/CultivosBuffer100
  // projects/mapbiomas-raisg/DATOS_AUXILIARES/RASTERS/COLOMBIA/CultivosBuffer500
  MaskRasterAdicional:[MascaraRasterAdicional],//[MascaraRasterAdicional]- Incluir geometrias para ampliar el área de la máscara Raster
  Altura:1, //0 no adiciona banda Altura  -  1 Adiciona banda altura 
  Pendiente:1, //0 no adiciona Banda Pendiente - 1 Adiciona banda de pendiente
  additionalSamples: {
    //polygons: [Mustras_adicionales_01,Mustras_adicionales_02 ],  // (este es un ejemplo)
    polygons: [
  M18_1985_1986,M18_1987_1988,M18_1989_1990,M18_1991_1992,M18_1993_1994,
  test_27_85
  //M18_1995_1996,M18_1997_1998,M18_1999_2000,M18_2001_2002,M18_2003_2004,
  //M18_2005_2006,M18_2007_2008,M18_2009_2010,M18_2011_2012,M18_2013_2014,
 // M18_2015_2016,M18_2017_2018,M18_2019_2020,M18_2021_2022,M18_2023_2024,
 
 /* 
  M27_1985_1987,M27_1987_1989,M27_1989_1991,M27_1991_1993,M27_1993_1995,
  M27_1995_1997,M27_1997_1999,M27_1999_2001,M27_2001_2003,M27_2003_2005,
  M27_2005_2007,M27_2007_2009,M27_2009_2011,M27_2011_2013,M27_2013_2015,
  M27_2015_2017,M27_2017_2019,M27_2019_2021,M27_2021_2023,
  M27,
   */   
    ],
    Periodo: [
       [1985,1986],
       [1987,1988],
       [1989,1990],
       [1991,1992],
       [1993,1994],
       [1985,1985]
      ], // este parámetro no se modifica, ya que en el script edita automáticamente mas abajo 
    classes: [
      
  18,18,18,18,18,
  27
 // 18,18,18,18, 18,
  //18,18,18,18,18,
  //18,18,18,18,18,
   
   /*
  27,27,27,27,27,
  27,27,27,27,27,
  27,27,27,27,27,
  27,27,27,27,
  27,
  
  */
      ], 
    points: [
     200,200,200,200,200,
     300
      //700,700,700,700,700,
      //700,700,700,700,700,
      //700,700,700,700,700,

    /* 
   500,500,500,500,500,
   500,500,500,500,500,
   500,500,500,500,500,
   500,500,500,500,
   1000, 
   */
     ] // este parametro de define la cantidad de puntos que va a generar a partir de todas las geometrias de muestras adicionales
  },
  cremap : [REMAP_27],
  //MascaraAOI : [geometry],
  MascaraAOI : [],   // Otra alternativa para emascarar, para esto incluir las geometrias subidas a un asset o dibujadas dentro del  GEE ej. MascaraAOI : [GeometriaMascara01]
                     // esto para deliminar en una nueva área de la región 
  yearsPreview: [
   
    1985, 1986, 1987, 1988, 1989, 1990,
    //1991, 1992, 1993, 1994, 1995,
   // 1996, 1997, 1998, 1999, 2000, 2001, 2002, 2003, 2004, 2005,
   //2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015,
  // 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023,
  2024, 2025
    
    ], // parametro de para visualizar un año en particulas, sin embargo no se recomienda visualizar el resultado, por que consume  bastante memoria e incluso genera un error.
  driveFolder: 'RF-CLASSIFICATION-AGRICULTURA',
  samplesVersion: 1,// versión de entrada de puntos de muestras
  versionInputME:1, // Versión de entrada de muestras estables 
  outputVersion: 1, // versión de salida de la clasificación 
  Graficar:{
      graficar:false, // true imprimir el grafico -- false-> no imprimir el gráfico
      claseGraph:18,// clase que se graficará en la consola, tando la class original como la filtrada
    },
  years: [//Comentar aquí los años que no tienen mosaico en la región
  1985, 1986, 1987, 1988, 1989, 1990, 1991, 1992, 1993, 1994, 1995,
  1996, 1997, 1998, 1999, 2000, 2001, 2002, 2003, 2004, 2005, 2006, 
  2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017,
  2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025
 ]
};

var YearRun = 1985;

var regionMask;
var geom;
var trees = param.trees

/**
 * ----------------------------------------------------------------------------------------------
 * INICIALIZACIÓN DE LA APLICACsampling_03IÓN
 * Self invoked expresion que ejecuta el paso 4 de la metodología
 * ----------------------------------------------------------------------------------------------
 */
 
var palette = require('users/raisgmb01/projects-mapbiomas:mapbiomas-colombia/collection-5/modules/Palettes.js').get('ColombiaCol1');

var MaskMosaic;
var class4FT,reg;

var assets = {
  regions: 'projects/mapbiomas-colombia/assets/DATOS_AUXILIARES/VECTORES/AGRICULTURA/Regiones_agri_2024_c6',
  trainingSamples: 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/STEP_02/',
  stablePix : 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/STEP_02/muestras-estables/',
  input: 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/STEP_02',
  outputs:'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/clasificacion/',
};

var yearsPreview = param.yearsPreview;

/// para excluir
var exclusionAreas = param.cremap
var allExclusionAreas, exclusionStartingMask, exclusionFinishMask;

var fixOverLap = function(fea){
  return fea.union(fea)
}

if(exclusionAreas && exclusionAreas.length > 0 ) {
  exclusionAreas = exclusionAreas.map(fixOverLap)
  allExclusionAreas = ee.FeatureCollection(exclusionAreas)//.merge(exclusion_table);;
    //.map(function(item) { return item.set('version', 1) });
  
  exclusionStartingMask = allExclusionAreas
    .reduceToImage(['y0'], ee.Reducer.min())
    .clipToBoundsAndScale({
      geometry: allExclusionAreas.geometry(),
      scale: 30
    });
    
  exclusionFinishMask = allExclusionAreas
    .reduceToImage(['y1'], ee.Reducer.max())
    .clipToBoundsAndScale({
      geometry: allExclusionAreas.geometry(),
      scale: 30
    });
}






var region = getRegion(
  assets.regions, param.regionId);
  
regionMask = region.rasterMask
reg = region.vector;
var additionalSamples = param.additionalSamples

var c=0;
var geo;

//// codigo que hace mas lento el proceso
// additionalSamples.polygons.forEach(function(Ele){
//   geo = Ele.getInfo()
//   additionalSamples.Periodo[c] =[geo.features[0].properties.PIni,geo.features[0].properties.PFin] 
//   c = c+1;
//   print('Geometria '+c+' - Periodo',geo.features[0].properties.PIni+'-'+geo.features[0].properties.PFin)
// })


// Mosaics
//// SE CARGAN LOS MOSAICOS 
var paths_col3 = require('users/raisgmb01/projects-mapbiomas:mapbiomas-colombia/collection-7/modules/CollectionDirectories.js').paths;

var mosaicCollections = paths_col3.mosaics_col.map(function(path){
  return ee.ImageCollection(path)
})
var mosaicCollections = mosaicCollections[0]
                      .merge(mosaicCollections[1])
                      .merge(mosaicCollections[2])
                      .merge(mosaicCollections[3])
                      .filter(ee.Filter.eq('country','COLOMBIA'))
                      
var mosaic = getMosaic(paths_col3, mosaicCollections, reg);

// Generar el análisis de variables y la clasificación
var regionId = param.regionId
var classified_collect = []

var trainingSamplesPath = assets.trainingSamples + 'samples-' + 
                          'COLOMBIA' + '-' + regionId;
var trainingSamples = ee.FeatureCollection(
      trainingSamplesPath + '-'+ param.samples_start_end[0]+ '-' + param.samples_start_end[1] + '-' + 'p03' + '-' + param.samplesVersion)




param.years.forEach(function(year){
  
  var yearMosaic = mosaic.filter(ee.Filter.eq('year',year))
                          .median()
                          
  var yearMosaic_classify = yearMosaic.select(param.variables)
  
  //print('yearMosaic',yearMosaic)
  var classified = ee.Image(0).clip(reg)
  
  var bands = yearMosaic_classify.bandNames();
  var contained = bands.containsAll(ee.List(param.variables));
  var nBands = bands.size();
  
  // Aplicamos la correccionde bandas que están enmascaradas -sol 2023-05-22
  var maskBB = yearMosaic_classify.select('blue_median').multiply(0)
  yearMosaic_classify = yearMosaic_classify.unmask(maskBB)
  
  var MosEmpy = region.rasterMask.where(yearMosaic.select(0).gt(-10),0)
  
  var yearTrainingSamples = trainingSamples.filter(ee.Filter.eq('year',year))
                                  .filter(ee.Filter.eq('reference',27))
                                  .limit(20)
  
  if(additionalSamples.polygons.length > 0){
    var newSamples = resampleCover(yearMosaic_classify, additionalSamples, year);
    yearTrainingSamples = yearTrainingSamples.filterBounds(region.vector)
      .merge(newSamples);
    //yearTrainingSamples = newSamples
  } 

  var nClasSample = ee.List(
    ee.Algorithms.If(
      contained,
      yearTrainingSamples
        .reduceColumns(ee.Reducer.toList(), ['reference'])
        .get('list'),
      null
    )
  );
  nClasSample = ee.List(nClasSample)
                      .reduce(ee.Reducer.countDistinct());
                      
  print('numero de clases '+year,nClasSample)      
  
  // Definir clasificador y generar tablas de importancia
  var classifier = ee.Classifier.smileRandomForest({
        numberOfTrees: trees, 
        variablesPerSplit: 1
    });
  
  var classified_year = randomForestsClassify(classifier, yearTrainingSamples, yearMosaic,
                          nBands, nClasSample, bands, year, MosEmpy)
                          
  print('classified_year',classified_year)                        
  if(exclusionAreas && exclusionAreas.length > 0 ){
    classified_year = classified_year.where(exclusionStartingMask.lte(year).and(exclusionFinishMask.gte(year)), 27);
  }

  classified_year = classified_year.rename('classification_'+year)
  classified_collect.push(classified_year)

  print('-----------------')
  
  if(yearsPreview.indexOf(year) > -1){
    
    
     
  Map.addLayer(yearMosaic,{bands:['swir1_median', 'nir_median', 'red_median'],
                              gain: [0.08, 0.06, 0.2]},
                              'Mosaic Green ' +  year, false);

  Map.addLayer(yearMosaic,{bands: ['nir_median', 'swir1_median', 'red_median'],
                              gain: [0.06, 0.08, 0.2]},
                               'MosaicRed ' + year.toString(), false);

  Map.addLayer(classified_year.select('classification_'+year),      {
        min: 0,
        max: 50,
        palette: palette
      },'classified'+year,false) 
    
  }

})


var final_class = ee.ImageCollection.fromImages(classified_collect).toBands()

var names_bands = final_class.bandNames().getInfo()
names_bands = names_bands.map(function(name){
  return name.toString().split('_').slice(1, 3).join('_')
})

final_class = final_class.rename(names_bands)

var final_class = final_class.set({
      code_region: param.regionId,
      pais: param.pais,
      version: param.outputVersion.toString(),
      RFtrees: param.trees,
      samples_version: param.samplesVersion,
      descripcion: 'clasificacion-v1',
      paso: 'P04'
    });


print('clasificación final',final_class )


var regionMascara = ee.FeatureCollection([]);
if ( param.MascaraAOI.length>0){
   param.MascaraAOI.forEach(function(Elemento){
     regionMascara = regionMascara.merge(Elemento)
    })  
  //region = reg
  final_class = final_class.clip(regionMascara)
  final_class = final_class.mask(classified.gt(0))
  Map.addLayer(regionMascara,{},'Nueva máscara (AOI)',true)
} 

// Exportar assets a GEE y Google Drive
var basePath = assets.outputs, //'projects/mapbiomas-raisg/TRANSVERSALES/PERU/COLECCION5/AGRICULTURA/clasificacion/',
    filename = 'AGRICULTURA-'+regionId + '-' + param.pais + '-' + param.outputVersion,
    imageId = basePath + filename;

exportImage(
  final_class, filename, imageId, region.vector, param.driveFolder);

/**
 * Función para generar region de interés (ROI) con base en
 * las región de clasificación o una grilla millonésima contenida en ella
 */
function getRegion(regionPath, regionId){
  
  
  var region = ee.FeatureCollection('projects/mapbiomas-colombia/assets/DATOS_AUXILIARES/VECTORES/AGRICULTURA/Regiones_agri_2024_c6')
       .filterMetadata("id_regionc", "equals", regionId);
        
  //print('region',region)
  Map.addLayer(region.style({color:'red',fillColor:'00000000'}),{},'region',false)
  var regionMask01 = region
    .map(setVersion)
    .reduceToImage(['version'], ee.Reducer.first());

  return {
    vector: region,
    rasterMask: regionMask01
  };

}

/**
 * Función para asignar una versión arbitraria
 * Este campo se asigna y luego se usa como referencia para la conversión a raster
 */
function setVersion(item) { return item.set('version', 1) }

/**
 * Función para filtrar mosaicos
 * Permite filtrar los mosaicos por codigo de región y grilla 250.000,
 * También gestiona la selección de índices que serán utilizados para generar los
 * puntos de entrenamiento.
 */
function getMosaic(paths,mosaicCollections,SelRegion ) {
    
  // Seleccionando capas Hand 
  var hand30_100 = ee.ImageCollection("users/gena/global-hand/hand-100"),
    hand30_1000 = ee.Image("users/gena/GlobalHAND/30m/hand-1000"),
    hand90_1000 = ee.Image("users/gena/GlobalHAND/90m-global/hand-1000"),
    hand30_5000 = ee.Image("users/gena/GlobalHAND/30m/hand-5000"),
    swbd = ee.Image("MODIS/MOD44W/MOD44W_005_2000_02_24"),
    altitude = ee.Image("JAXA/ALOS/AW3D30_V1_1"),
    // slppost = ee.Image("projects/mapbiomas-raisg/MOSAICOS/slppost2_30_v1"),
    // shademask2_v1 = ee.Image("projects/mapbiomas-raisg/MOSAICOS/shademask2_v1"),
    
    srtm = ee.Image("USGS/SRTMGL1_003");
    altitude = ee.Image("JAXA/ALOS/AW3D30_V1_1"),
    altitude = altitude.select('AVE').rename('altitude');
    
  // slppost = slppost.updateMask(regionMask).rename('slppost');
  var slope = ee.Terrain.slope(altitude).int8().rename('slope');
  // potential water (valleys)
  var thresholds = [0, 1, 2, 5, 10];
  
      /**
      * Compute hands and shade mask 2 layers
      */
      // smoothen HAND a bit, scale varies a little in the tiles
      hand30_100 = hand30_100.mosaic().focal_mean(0.1);
      swbd = swbd.select('water_mask');
      var swbdMask = swbd.unmask().not().focal_median(1);
      
      
      var HANDm = ee.List([]);
      thresholds.map(function(th) {
        var water = hand30_100.lte(th)
          .focal_max(1)
          .focal_mode(2, 'circle', 'pixels', 5).mask(swbdMask);
          
        HANDm = HANDm.add(water.mask(water)
          .set('hand', 'water_HAND_<_' + th + 'm'));
      });
      
      // water_hand	water (HAND < 5m)
      var HAND_water = ee.ImageCollection(HANDm);
      
      // exports hands
      hand30_100  = hand30_100.rename('hand30_100');
      hand30_1000 = hand30_1000.rename('hand30_1000');
      hand30_5000 = hand30_5000.rename('hand30_5000');
      hand90_1000 = hand90_1000.rename('hand90_1000');
      HAND_water  = HAND_water.toBands()
        .rename([
          'water_HAND_0m', 'water_HAND_1m', 'water_HAND_2m', 
          'water_HAND_5m', 'water_HAND_10m'
        ]);
      
      HAND_water = ee.ImageCollection([ee.Image(0),ee.Image(0),ee.Image(0),ee.Image(0),ee.Image(0)]).toBands().rename([
          'water_HAND_0m', 'water_HAND_1m', 'water_HAND_2m', 
          'water_HAND_5m', 'water_HAND_10m'
        ]).where(HAND_water.gte(0), HAND_water)
        
      var hands = hand30_100
        .addBands(hand30_1000).addBands(hand30_5000)
        .addBands(hand90_1000).addBands(HAND_water);

  
  var region_mosaics = ee.FeatureCollection(paths.regiones_mosaicos)
  
  
  var mosaics_filtered = mosaicCollections
                              .filterBounds(SelRegion)
                              .map(function(img){
                                return img.clip(region_mosaics.filter(ee.Filter.eq('id_region',img.get('region_code'))))
                                        .clip(SelRegion)
                                        .addBands([altitude,slope,hands])
                              })
                              //.filter(ee.Filter.eq('region_code', Number(mosaicRegion)))
                              
  return mosaics_filtered

}

/**
 * Función para tomar muestras complementarias o muestras de clases nuevas
 */
function resampleCover(mosaic_samples, additionalSamples, YearRun) {
  
  var polygons = additionalSamples.polygons,
      classIds = additionalSamples.classes,
      points = additionalSamples.points,
      newSamples = [];
  
  var cont=0;
  polygons.forEach(function(polygon, i) {
    polygon = polygon.filterBounds(reg)
    var newSample;
    
    if (YearRun >= additionalSamples.Periodo[cont][0] && YearRun <= additionalSamples.Periodo[cont][1]){
      newSample = mosaic_samples.sample({
        numPixels: points[i],
        region: polygon,
        scale: 30,
        projection: 'EPSG:4326',
        seed: 1,
        geometries: true,
        tileScale:param.tileScale
      })
      .map(function(item) { return item.set('reference', classIds[ i ]) });
      //print('newSample '+i,newSample)
      newSamples.push(newSample);
    }
    cont = cont+1
  });
  
  return ee.FeatureCollection(newSamples).flatten();

}

function randomForestsClassify(classifier, yearTrainingSamples, yearMosaic,
                              nBands, nClasSample, bands, year, MosEmpy){
    var classified = ee.Image(0).clip(reg); 
    
    classifier = ee.Classifier(
    ee.Algorithms.If(
      ee.Algorithms.IsEqual(nBands, 0),
      null, 
        ee.Algorithms.If(
          // solución al problema 'only one class'
          ee.Algorithms.IsEqual(nClasSample, 1),
          null,
          classifier.train(yearTrainingSamples, 'reference', bands)
        )
      )
    ); 
    
 
    // Generar la clasificacion
    var temp = yearMosaic.classify(classifier)
                .select(['classification'], ['classification_' + year])
                
    temp = temp.where(MosEmpy.gt(0),27)
      
      
  classified = ee.Image(
    ee.Algorithms.If(
      ee.Algorithms.IsEqual(nBands, 0),
      classified.addBands(
        ee.Image().updateMask(region.rasterMask)
        .rename('classification_' + year)
    ),
      ee.Algorithms.If(
        // solución al problema 'only one class'
        ee.Algorithms.IsEqual(nClasSample, 1),
        classified.addBands(
          ee.Image().updateMask(region.rasterMask)
            .rename('classification_' + year)
        ),
        classified.addBands(
          temp
        )
      )
    )
  ).unmask(27).updateMask(region.rasterMask).toByte();
  
  //print('classified',classified)
  //classified_collect.push(classified.slice(1))
  
  return classified.slice(1)
  
}


/**
 * Función para exportar assets a GEE y drive 
 */
function exportImage(image, imageName, imageId, region, driveFolder) {
  Export.image.toAsset({
    image: image.toInt8(),
    description: imageName,
    assetId: imageId,
    scale: 30,
    pyramidingPolicy: {
      '.default': 'mode'
    },
    maxPixels: 1e13,
    region: region.geometry().bounds()
  });

    
    Export.image.toDrive({
    image: image.toInt8(),
    description: imageName + '-DRIVE',
    folder: driveFolder,
    scale: 30,
    maxPixels: 1e13,
    region: region.geometry().bounds()
  });
    
  

}