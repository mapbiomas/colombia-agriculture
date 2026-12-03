/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 3 - CROSS-CUTTING: AGRICULTURE
 * STEP 04: JOIN FILTER
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Joins the history of the previous collection with the current
 *                classification, applying patches by specific geometry.
 * @inputs        - Classification ImageCollection (clasificacion/)
 *                - Region vector (Regiones_agri_2024_c6)
 *                - Previous collection integration image
 *                - Mosaic ImageCollections (paths.mosaics_col)
 * @outputs       - Earth Engine Asset: joined classification image
 *                  saved to clasificacion-ft/
 * ==============================================================================
 */

var param = {
    code_region: 30220,
    pais: 'COLOMBIA',
    year_view: [2019,2020,2021,2022,2023],  // Solo visualizacion  
    version_input: '1', //COLECCION 2
    version_output: '11', // COLECCION 3
    List_year_add: [2022, 2023, 2024, 2025], // Año a agregar de COLECCION 3
    remapGeometry: [
      incluir_18_2020_2021
      ]
   }
  
// input
var paths = require('users/raisgmb01/projects-mapbiomas:mapbiomas-colombia/collection-7/modules/CollectionDirectories.js').paths;



var AssetAgricultureClass = 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/clasificacion'
var OutputAsset = 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/clasificacion-ft/'
var assetcoleccion2= 'projects/mapbiomas-public/assets/amazon/lulc/collection6/mapbiomas_collection60_integration_v1'


var basePath = 'projects/mapbiomas-colombia/assets/DATOS_AUXILIARES/'
var regions_class = ee.FeatureCollection(basePath + 'VECTORES/AGRICULTURA/Regiones_agri_2024_c6')
                      .filter( ee.Filter.eq('id_regionc', param.code_region) )


//// SE CARGAN LOS MOSAICOS 
var mosaicCollections = paths.mosaics_col.map(function(path){
  return ee.ImageCollection(path)
})
var mosaicCollections = mosaicCollections[0]
                        .merge(mosaicCollections[1])
                        .merge(mosaicCollections[2])
                        .merge(mosaicCollections[3])
                        .filter(ee.Filter.eq('country','COLOMBIA'))
                       
var mosaics = getMosaic(param.code_region)


// var AssetRegionsRaster = 'projects/mapbiomas-raisg/DATOS_AUXILIARES/RASTERS/clasificacion-regiones-3';
 
var palettes = require('users/mapbiomas/modules:Palettes.js');
var eePalettes = require('users/gena/packages:palettes');


var regions = regions_class

var mosaicRegion = param.code_region.toString().slice(0, 3);
// var regionRaster = ee.Image(AssetRegionsRaster).eq(param.code_region).selfMask()
if (mosaicRegion=='211' || mosaicRegion=='205'){mosaicRegion='210'}
var setVersion = function(item) { return item.set('version', 1) };
var regionRaster = regions
                      .map(setVersion)
                      .reduceToImage(['version'], ee.Reducer.first());
                      
                      
var collect_mosaic = mosaics
            .select(['swir1_median', 'nir_median', 'red_median']);
            
var collection1 = ee.Image(assetcoleccion2)

collection1 = collection1.where(collection1.eq(18),18)
                         .where(collection1.neq(18),27) 
                         .updateMask(regionRaster)


var clasificacion3 = ee.ImageCollection(AssetAgricultureClass)
                      .filter(ee.Filter.eq('region',param.code_region))
                      .filter(ee.Filter.eq('version',param.version_input))
                      // .filterMetadata('metodo', 'equals', 'Random forest')
                      .mosaic()
                      


print('clasificacion3',clasificacion3)
                      
var years_join = param.List_year_add.map(function(year){
  return 'classification_'+year
})                  
                      

var clasificacion_join = clasificacion3.select(years_join)                     
print('clasificacion_join',clasificacion_join)

var colleccion3 = collection1.addBands(clasificacion_join, null, true).updateMask(regionRaster)
print('colleccion3_joined',colleccion3)

//// incluir por areas
var years_new = ee.List.sequence(1985,2024)

function filterYears(years, startYear, endYear) {
  // return years.filter(ee.Filter.lt(
  //   'item', startYear))
  return years.filter(ee.Filter.and(
    ee.Filter.gte('item', startYear),
    ee.Filter.lte('item', endYear)
  ));
}


var geoms_include = param.remapGeometry
geoms_include.forEach(function(fea){
  var temp1 = fea.getInfo().features[0].properties
  var t0 = temp1.t0
  var t1 = temp1.t1
  
  var filtered_years = filterYears(years_new, t0, t1).getInfo().map(function(y){return 'classification_'+y})
  var clasificacion_aditional_years = clasificacion3.clip(fea)
  
  // Map.addLayer(clasificacion_aditional_years,{},'clasificacion_aditional_years')
  filtered_years.forEach(function(band){
    var tempCol2 = colleccion3.select(band)
    var tempExtraYeras = clasificacion_aditional_years.select(band)
    // print('tempExtraYeras',tempExtraYeras)
    
    tempCol2 = tempCol2.where(tempExtraYeras.eq(18),tempExtraYeras)
    
    colleccion3 = colleccion3.addBands(tempCol2, null, true)//.updateMask(regionRaster)

    return tempCol2 
  })
  

})


/**
* Export images to asset
*/
var imageName = 'AGRICULTURA-'+param.pais + '-' + param.code_region + '-' + param.version_output;

colleccion3 = colleccion3
                  .set('code_region', param.code_region)
                  .set('pais', param.pais)
                  .set('version', param.version_output)
                  .set('descripcion', 'join')
                  .set('paso', 'S04-1')
                  
print('colleccion3_joined_final',colleccion3);

Export.image.toAsset({
    'image': colleccion3,
    'description': imageName,
    'assetId':  OutputAsset + imageName,
    'pyramidingPolicy': {
        '.default': 'mode'
    },
    'region': regions.geometry().bounds(),
    'scale': 30,
    'maxPixels': 1e13
});

/**
* Layers
*/

  param.year_view.forEach(function(year) {
  
    var vis = {
        'bands': ['classification_' + year],
        'min': 0,
        'max': 34,
        'palette': palettes.get('classification2'),
        'format': 'png'
     };

    var mosaicYear = collect_mosaic.filterMetadata('year', 'equals', year)
      .mosaic()
      .clip(regions);
      
    Map.addLayer(
      mosaicYear,
      {
        bands: ['swir1_median', 'nir_median', 'red_median'],
        gain: [0.08, 0.06, 0.2]
      },
      'MOSAICO ' + year.toString(), false
    );
    
    if (year < 2025) {
      Map.addLayer(
      collection1,
      vis,
      'clasificacion col6- ' + year, false)
    }
    
      Map.addLayer(
      colleccion3,
      vis,
      'clasificacion col7-' + year, false)

   });

function getMosaic(regionId){
  
  var region_mosaics = ee.FeatureCollection(paths.regiones_mosaicos)
  
  var mosaics_filtered = mosaicCollections
                              .filterBounds(regions_class)
                              .map(function(img){
                                return img.clip(region_mosaics.filter(ee.Filter.eq('id_region',img.get('region_code'))))
                                        .clip(regions_class)
                              })
                              //.filter(ee.Filter.eq('region_code', Number(mosaicRegion)))
                              
  return mosaics_filtered
}