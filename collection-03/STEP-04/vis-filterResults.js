/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 3 - CROSS-CUTTING: AGRICULTURE
 * STEP 04: FILTER RESULTS VISUALIZATION
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Shows the original and filtered classifications side by side to
 *                review the result of each filter.
 * @inputs        - Classification ImageCollection (clasificacion/)
 *                - Filtered classification ImageCollection (clasificacion-ft/)
 *                - Region vector (Regiones_agri_2024_c6)
 *                - Mosaic ImageCollections (paths.mosaics_col)
 * @outputs       - Earth Engine UI: interactive map
 * ==============================================================================
 */

var param = {
    'code_region': 30220,
    'country': 'COLOMBIA',
    'paso': 'CF', // CO: CLASIFICACION ORIGINAL,  CF: Clasificacion con filtros
    'version_input': '11',
    'loadFirstStep':true
};
var paths = require('users/raisgmb01/projects-mapbiomas:mapbiomas-colombia/collection-7/modules/CollectionDirectories.js').paths;
var result 
if (param.paso == 'CO'){
    result = 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/clasificacion';
} else {
    result = 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/clasificacion-ft';
}

var regionesclass = 'projects/mapbiomas-colombia/assets/DATOS_AUXILIARES/VECTORES/AGRICULTURA/Regiones_agri_2024_c6';


var years = [ 1985, 1986, 1987, 1988, 1989,1990, 
              1991, 1992, 1993, 1994, 1995, 1996, 
              1997, 1998, 1999, 2000, 2001, 2002, 
              2003, 2004, 2005, 2006, 2007, 2008, 
              2009, 2010, 2011, 2012, 2013, 2014, 
              2015, 2016, 2017, 2018, 2019, 2020, 
              2021, 2022, 2023, 2024, 2025
              ];
var palette = require('users/raisgmb01/projects-mapbiomas:mapbiomas-colombia/collection-5/modules/Palettes.js').get('ColombiaCol1')


var regionclas = ee.FeatureCollection(regionesclass).filterMetadata('id_regionc', 'equals', param.code_region);



//// SE CARGAN LOS MOSAICOS 
var mosaicCollections = paths.mosaics_col.map(function(path){
  return ee.ImageCollection(path)
})
var mosaicCollections = mosaicCollections[0]
                        .merge(mosaicCollections[1])
                        .merge(mosaicCollections[2])
                        .merge(mosaicCollections[3])
                        .filter(ee.Filter.eq('country','COLOMBIA'))
                        
                        
var mosaics = getMosaic(paths, mosaicCollections,regionclas)

var collection 
if (param.paso == 'CO'){
    collection = ee.ImageCollection(result)
                .filterMetadata('region', 'equals', param.code_region)
                .filterMetadata('version', 'equals', param.version_input)
} else {
    collection = ee.ImageCollection(result)
                .filter(ee.Filter.neq('descripcion', 'gapfill metadata'))
                .filterMetadata('code_region', 'equals', param.code_region)
                .filterMetadata('version', 'equals', param.version_input)
}
// print(collection)

var maps = [],
    map,
    mosaic; 

for (var i = 0; i < years.length; i++) {
  
  var mosaics_year = mosaics.filterMetadata('year', 'equals',years[i]).mean().clip(regionclas)

    mosaic = collection.mosaic().select('classification_'+ String(years[i]));
    var check_classified = mosaic.eq(18).selfMask().multiply(18)
    map = ui.Map();
    

    map.add(ui.Label(String(years[i]), {
        'position': 'bottom-left',
        'fontWeight': 'bold'
    }));
    
    map.addLayer(regionclas, {
        'palette': 'cccccc',
        'opacity': 0.6
    },
    'regiones',false
    );

    
    
    map.addLayer(mosaics_year,{bands: ['swir1_median', 'nir_median', 'red_median'],gain: [0.08, 0.06, 0.2]},'Mosaic Green' + String(years[i]), true);
    if(param.loadFirstStep){
    map.addLayer(check_classified, {
    "bands": 'classification_'+ String(years[i]), //classification
    "palette": 'purple',
        "format": "png"
}, years[i]+'primer paso');}


    maps.push(map);
}

// blank map
maps.push(ui.Map());

var linker = ui.Map.Linker(maps);

// Create a title.
var title = ui.Label('Clasificación Agricultura Collection 3 - Mapbiomas Colombia - '+param.code_region, {
    stretch: 'horizontal',
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: '15px',

});

// Create a grid of maps.
var mapGrid = ui.Panel([
    ui.Panel([maps[0], maps[1], maps[2]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
    ui.Panel([maps[3], maps[4], maps[5]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
    ui.Panel([maps[6], maps[7], maps[8]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
     ui.Panel([maps[9], maps[10], maps[11]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
     ui.Panel([maps[12], maps[13], maps[14]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
     ui.Panel([maps[15],maps[16], maps[17]],
            ui.Panel.Layout.Flow('horizontal'), {
                stretch: 'both'
            }),
    ui.Panel([maps[18], maps[19], maps[20]],
        ui.Panel.Layout.Flow('horizontal'), {
            stretch: 'both'
        }),
    ui.Panel([maps[21], maps[22], maps[23]],
        ui.Panel.Layout.Flow('horizontal'), {
            stretch: 'both'
        }),
    ui.Panel([maps[24], maps[25], maps[26]],
        ui.Panel.Layout.Flow('horizontal'), {
            stretch: 'both'
        }),
    ui.Panel([maps[27],maps[28], maps[29]],
        ui.Panel.Layout.Flow('horizontal'), {
            stretch: 'both'
        }),
    ui.Panel([maps[30], maps[31], maps[32]],
        ui.Panel.Layout.Flow('horizontal'), {
            stretch: 'both'
        }),
    ui.Panel([maps[33], maps[34], maps[35]],
        ui.Panel.Layout.Flow('horizontal'), {
            stretch: 'both'
        }),
    ui.Panel([maps[36], maps[37], maps[38]],
        ui.Panel.Layout.Flow('horizontal'), {
            stretch: 'both'
        }),
    ui.Panel([maps[39], maps[40]],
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
