/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 3 - CROSS-CUTTING: AGRICULTURE
 * STEP 01: MOSAICS VISUALIZATION
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Shows the annual mosaics next to the reference classification to
 *                review them before sampling.
 * @inputs        - Region vector (Regiones_agri_2024_c6)
 *                - Mosaic ImageCollections (mosaics-pathrow-2, col-amazonia-pathrow)
 *                - Classification ImageCollection (clasificacion/ or clasificacion-ft/)
 * @outputs       - Earth Engine UI: interactive map
 * ==============================================================================
 */

var param = { 
    'code_region': 30201,
    'country': 'COLOMBIA',
    'paso': 'CO', // CO: CLASIFICACION ORIGINAL,  CF: Clasificacion con filtros
    'version_input': 1,
};
var pais ='Colombia'
var CodRegMosaico = 302 // solo ingresar una region de mosaico de referencia  para captar todo el pais



var paths = require('users/raisgmb01/projects-mapbiomas:mapbiomas-colombia/collection-5/modules/CollectionDirectories.js').paths;
var palette = require('users/raisgmb01/projects-mapbiomas:mapbiomas-colombia/collection-5/modules/Palettes.js').get('ColombiaCol1');
// var palette = require('users/mapbiomas/modules:Palettes.js').get('classification2');
print(palette);

var result 
if (param.paso == 'CO'){
    result = 'projects/mapbiomas-raisg/PRODUCTOS/COLOMBIA/COLECCION5/clasificacion';
} else {
    result = 'projects/mapbiomas-raisg/PRODUCTOS/COLOMBIA/COLECCION5/clasificacion-ft';
}

var regionesclass = 'projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/COLOMBIA/Regiones_agri_2024_c6';
var region = ee.FeatureCollection('projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/COLOMBIA/Regiones_agri_2024_c6').filterMetadata("id_regionc","equals",param.code_region);



var years = [ 1985, 1986, 1987, 1988, 1989,1990, 
              1991, 1992, 1993, 1994, 1995, 1996, 
              1997, 1998, 1999, 2000, 2001, 2002, 
              2003, 2004, 2005, 2006, 2007, 2008, 
              2009, 2010, 2011, 2012, 2013, 2014, 
              2015, 2016, 2017, 2018, 2019, 2020, 
              2021,2022,2023, 2024, 2025
              ];


// var asset = "projects/mapbiomas-raisg/COLECCION2/P01_Mosaicos/mosaicos-c2";
var asset = "projects/mapbiomas-raisg/MOSAICOS/mosaics-pathrow-2";
var regionclas = ee.FeatureCollection(regionesclass).filterMetadata('id_regionC', 'equals', param.code_region);
var collection2 = ee.ImageCollection(asset)
                //.filterMetadata('region_code', 'equals', param.code_region)
                .filter(ee.Filter.eq('country',pais.toUpperCase()))
                
            
// print(regionclas)


// Mosaicos

  var assets = {
    mosaics: "projects/mapbiomas-raisg/MOSAICOS/col-amazonia-pathrow",

  };

var assetsMosaics = [ assets.mosaics,assets.mosaics22 ];
  var mosaicRegion = param.code_region.toString().slice(0, 3);

var mosaic = ee.ImageCollection(assetsMosaics[0]).filterMetadata('region_code', 'equals', Number(mosaicRegion));
             
// print(mosaic.limit(10))
    
            
              
              
              

var collection 
if (param.paso == 'CO'){
    collection = ee.ImageCollection(result)
                .filterMetadata('code_region', 'equals', param.code_region)
                .filterMetadata('version', 'equals', param.version_input)
} else {
    collection = ee.ImageCollection(result)
                .filter(ee.Filter.neq('descripcion', 'gapfill metadata'))
                .filterMetadata('code_region', 'equals', param.code_region)
                .filterMetadata('version', 'equals', param.version_input)
}
 print(collection)

var maps = [],
    map,
    mosaic,
    mosaic2; 

for (var i = 0; i < years.length; i++) {


    // mosaic = collection.mosaic().select('classification_'+ String(years[i]));
    mosaic2 = mosaic.filterMetadata('year', 'equals',years[i])//Mosaicos
    
    // print(mosaic2)

    map = ui.Map();

    map.add(ui.Label(String(years[i]), {
        'position': 'bottom-left',
        'fontWeight': 'bold'
    }));
    
      
      map.addLayer(mosaic2.mean().clip(region),{bands: ['swir1_median', 'nir_median', 'red_median'],gain: [0.08, 0.06, 0.2]},'Mosaic Green' + years[i], false);
      map.addLayer(mosaic2.mean().clip(region),{bands: ['nir_median', 'swir1_median', 'red_median'],gain: [0.06, 0.08, 0.2]},'Mosaic Red' + years[i], true);
      map.addLayer(mosaic2.mean().clip(region), {bands: ['swir2_median', 'swir1_median', 'red_median'],gain: [0.1, 0.06, 0.1]},'Mosaic Beta' + years[i], false);
      map.addLayer(mosaic2.mean().clip(region),{bands: ['nir_median', 'swir1_median', 'red_median'],gain: [0.05, 0.04, 0.08],'gamma': 0.45}, 'Mosaic Gamma ɣ ' + years[i], false);
      map.addLayer(mosaic2.mean().clip(region),{bands: ['swir2_median', 'nir_median', 'blue_median'],gain: [0.05, 0.04, 0.08]}, 'Mosaic Phi φ ' + years[i], false);

    
    // Mapa.addLayer(img.select('classification_' + year).unmask(27).updateMask(regionMask),{min: 0,max: 34,palette: palette},'Clasificación ' + year, false);
    
    // map.addLayer(mosaic, {
    // "bands": 'classification_'+ String(years[i]), //classification
    // "min": 0,
    // "max": 50,
    // palette: palette}, 'Clasificación ' + years[i],true);
    
map.drawingTools().setLinked(true);
    map.addLayer(region.style({fillColor: '00000066'}), {}, 'Región',false);

    maps.push(map);
}

// blank map
maps.push(ui.Map());

var linker = ui.Map.Linker(maps);

// Create a title.
var title = ui.Label('Visualización de Mosaicos - Tv Agricultura - Región: '+param.code_region, {
    stretch: 'horizontal',
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: '8px',

});

// Create a grid of maps.
var mapGrid = ui.Panel([
    ui.Panel([maps[0], maps[1], maps[2], maps[3], maps[4], maps[5], maps[6]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
    ui.Panel([maps[7], maps[8], maps[9], maps[10], maps[11], maps[12], maps[13]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
    ui.Panel([maps[14], maps[15], maps[16], maps[17], maps[18], maps[19], maps[20]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
    ui.Panel([maps[21], maps[22], maps[23], maps[24], maps[25], maps[26], maps[27]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
    ui.Panel([maps[28], maps[29], maps[30], maps[31], maps[32], maps[33], maps[34]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
    ui.Panel([maps[35], maps[36], maps[37],maps[38],maps[39],maps[40]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
  ],
    ui.Panel.Layout.Flow('vertical'), {
        stretch: 'both'
    }
);

// Add the maps and title to the ui.root.
ui.root.widgets().reset([title, mapGrid]);
ui.root.setLayout(ui.Panel.Layout.Flow('vertical'));

maps[0].centerObject(regionclas,8);
