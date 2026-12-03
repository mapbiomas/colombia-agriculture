/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 3 - CROSS-CUTTING: AGRICULTURE
 * STEP 04: TEMPORAL FILTER
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Applies a temporal filter to the classification time series to
 *                remove isolated year-to-year class changes.
 * @inputs        - Classification ImageCollection (clasificacion/)
 *                - Region vector (Regiones_agri_2024_c6)
 *                - Mosaic ImageCollections (paths.mosaics_col)
 * @outputs       - Earth Engine Asset: temporally filtered classification image
 *                  saved to clasificacion-ft/
 * ==============================================================================
 */

var param = {
  country: 'COLOMBIA',
  regionId: 30220,
  cover: '',
  year: 2023,
  inputVersion: '11',
  outputVersion: '2',
  optionalFilters: {
    fourYears: true,    //  true, false,
    fiveYears: false,   //  true, false,
  }
};



// params
var country = param.country;
var regionId = param.regionId;
var cover = param.cover;
var inputVersion = param.inputVersion;
var outputVersion = param.outputVersion;
var year = param.year;
var optionalFilters = param.optionalFilters;
var first =  [18];              //Filtro de primer año
var last =   [18];              //Filtro de ultimo año
var middle = [18,27,18];       //Filtro de años intermedios

/**
 * Imports
 */
// colors
var palette = require('users/raisgmb01/projects-mapbiomas:mapbiomas-colombia/collection-5/modules/Palettes.js').get('ColombiaCol1');

print(palette)


// regions


var regionsLayer = ee.FeatureCollection('projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/COLOMBIA/Regiones_agri_2024_c6')
  .filter(
    ee.Filter.eq('id_regionc', regionId)
  )
  .map(function(item) { return item.set('version', 1) });

var regionsRaster = regionsLayer
  .reduceToImage(['version'], ee.Reducer.first());



// input collection
var path;

var fullRegion = country + '-' + regionId;

var inputDir = 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/clasificacion';
if(inputVersion === '1') path = inputDir + '/AGRICULTURA-' + regionId+'-' +country+'-' + inputVersion;
else path = inputDir + '-ft/AGRICULTURA-' + fullRegion + '-' + inputVersion; 


var classification = ee.Image(path);
// Map.addLayer(classification,{},"clas1")


var image = classification;

print("classification",classification)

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
                        
                        
var mosaics = getMosaic(paths,mosaicCollections,regionsLayer)
                      .select(['swir1_median', 'nir_median', 'red_median']);
            
var mosaic = mosaics
  .filterMetadata('year', 'equals', year);
  
print("mosaic",mosaic)



var years = [
  1985, 1986, 1987, 1988, 1989, 1990, 1991, 1992, 1993, 1994, 1995, 1996, 
  1997, 1998, 1999, 2000, 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008, 
  2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020,
  2021, 2022, 2023, 2024, 2025
];

var selectBands = years.map(function(band){
  return 'classification_'+band
}) 

// -------TRANSVERSALES--------
var assets_finales_c3 = require('users/kahuertas/INTEGRADOSC3:assets_finales_c3.js')
var agri18 = ee.ImageCollection("projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/clasificacion-ft")
  .filter(ee.Filter.neq('descripcion', 'gapfill metadata'))
  .filter(ee.Filter.inList('system:index',assets_finales_c3.get('assetsAgricultura')))
  .map(function(image){return image.updateMask(image.eq(18))})
  .select(selectBands)
  .mosaic()
  
print('agri18',agri18)

function get_acumulado(imagen,clase){
  
  var acumualado_clase = imagen
                        .eq(clase)       // Píxeles que son de la clase
                        .reduce('sum')   // Conteo de ocurrencias temporales
                        .selfMask();     // Enmascara valores nulos
                        
  var clase_2anios =  acumualado_clase.eq(2).selfMask();   
  var clase_1anios =  acumualado_clase.eq(1).selfMask();  
  
  var result = {
    'acumulado': acumualado_clase,
    'anio1': clase_1anios,
    'anio2': clase_2anios
  }
                        
  return result
}


var process_agri  = get_acumulado(agri18,18)
var acumulado_agri  = process_agri.acumulado
var anio1_agri  = process_agri.anio2
var anio2_agri  = process_agri.anio2

/**
 * Setup masked bands to original image
 */
var bandnameReg = image.bandNames();
var bands = bandnameReg.getInfo();
var classif = ee.Image(0);

var bandNames = ee.List(
  years.map(function (year) {
    return 'classification_' + String(year);
  })
);

if(bands[0] === 'constant') bands = bands.slice(1);

bands.forEach(
  function (bandName) {
    var year = parseInt(bandName.split('_')[1], 10);
    
    var nodata = ee.Image(27);
    
    var mosaic =  mosaics
      .filterMetadata('year', 'equals', year);
    
    var mosaicBand = mosaic
      .select('swir1_median')
      .mosaic()
      .updateMask(regionsRaster);
    
    nodata = nodata.updateMask(mosaicBand);

    // Map.addLayer(nodata,{},"nodata",false)
    
    var newImage = ee.Image(0)
      .updateMask(regionsRaster)
      .where(nodata.eq(27), 27)
      .where(
        image.select(bandName).eq(1), 1
      );
    // Map.addLayer(newImage,{},"nodata",false)
    
    var band0 = newImage.updateMask(newImage.unmask().neq(0));

    classif = classif.addBands(band0.rename(bandName));
  }
);

image = classif.select(bandnameReg);

// generate a histogram dictionary of [bandNames, image.bandNames()]
var bandsOccurrence = ee.Dictionary(
    bandNames.cat(image.bandNames()).reduce(ee.Reducer.frequencyHistogram())
);

// insert a masked band 
var bandsDictionary = bandsOccurrence
  .map( function (key, value) {
    return ee.Image(
      ee.Algorithms.If(
        ee.Number(value).eq(2),
        image.select([key]).byte(),
        ee.Image().rename([key]).byte().updateMask(image.select(0))
      )
  )}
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

// setup temporal masks 
var mask3 = function(valor, ano, imagem){
  var prev = 'classification_' + (parseInt(ano, 10) - 1);
  var curr = 'classification_' + (parseInt(ano, 10));
  var next = 'classification_' + (parseInt(ano, 10) + 1);
  
  var mask = imagem
    .select(prev).eq (valor)
      .and(imagem.select(curr).neq(valor))
      .and(imagem.select(next).eq (valor));
  
  var muda_img = imagem.select(curr)
    .mask(mask.eq(1)).where(mask.eq(1), valor);
    
  var img_out = imagem
    .select(curr).blend(muda_img);
  
  return img_out;
};


var mask4 = function(valor, ano, imagem){
  var prev = 'classification_' + (parseInt(ano, 10) - 1);
  var curr = 'classification_' + (parseInt(ano, 10));
  var next = 'classification_' + (parseInt(ano, 10) + 1);
  var nex2 = 'classification_' + (parseInt(ano, 10) + 2);
  
  var mask = imagem
    .select(prev).eq (valor)
      .and(imagem.select(curr).neq(valor))
      .and(imagem.select(next).neq(valor))
      .and(imagem.select(nex2).eq (valor));
  
  var muda_img  = imagem.select(curr)
    .mask(mask.eq(1)).where(mask.eq(1), valor);  
  
  var muda_img1 = imagem
    .select(next).mask(mask.eq(1)).where(mask.eq(1), valor); 

  var img_out = imagem.select(curr).blend(muda_img).blend(muda_img1);

  return img_out;
};

var mask5 = function(valor, ano, imagem){
  var prev = 'classification_' + (parseInt(ano, 10) - 1);
  var curr = 'classification_' + (parseInt(ano, 10));
  var next = 'classification_' + (parseInt(ano, 10) + 1);
  var nex2 = 'classification_' + (parseInt(ano, 10) + 2);
  var nex3 = 'classification_' + (parseInt(ano, 10) + 3);

  var mask = imagem
    .select(prev).eq (valor)
      .and(imagem.select(curr).neq(valor))
      .and(imagem.select(next).neq(valor))
      .and(imagem.select(nex2).neq(valor))
      .and(imagem.select(nex3).eq (valor));
  
  var muda_img  = imagem
    .select(curr).mask(mask.eq(1)).where(mask.eq(1), valor);  
  
  var muda_img1 = imagem
    .select(next).mask(mask.eq(1)).where(mask.eq(1), valor);  
  
  var muda_img2 = imagem
    .select(nex2).mask(mask.eq(1)).where(mask.eq(1), valor);  
  
  var img_out = imagem
    .select('classification_'+ano)
    .blend(muda_img).blend(muda_img1).blend(muda_img2);
  
  return img_out;
};


var anos3 = [
  '1986','1987','1988','1989','1990','1991','1992','1993','1994','1995',
  '1996','1997','1998','1999','2000','2001','2002','2003','2004','2005',
  '2006','2007','2008','2009','2010','2011','2012','2013','2014','2015',
  '2016','2017','2018','2019','2020','2021','2022','2023','2024'
];


var anos4 = anos3.slice(0, -1);

var anos5 = anos4.slice(0, -1);


var window5years = function(imagem, valor){
  var img_out = imagem.select('classification_1985');
   
  for (var i_ano=0;i_ano<anos5.length; i_ano++){  
    var ano = anos5[i_ano];  
    img_out = img_out.addBands(mask5(valor,ano, imagem));
  }
  img_out = img_out.addBands(imagem.select('classification_2023'));
  img_out = img_out.addBands(imagem.select('classification_2024'));
  img_out = img_out.addBands(imagem.select('classification_2025'));
     
  return img_out;
};

var window4years = function(imagem, valor){
  var img_out = imagem.select('classification_1985');
  
  for (var i_ano=0;i_ano<anos4.length; i_ano++){  
    var ano = anos4[i_ano];  
    img_out = img_out.addBands(mask4(valor,ano, imagem));
  }
  img_out = img_out.addBands(imagem.select('classification_2024'));
  img_out = img_out.addBands(imagem.select('classification_2025'));
  
  return img_out;
};

var window3years = function(imagem, valor){
  var img_out = imagem.select('classification_1985');
  
  for (var i_ano=0;i_ano<anos3.length; i_ano++) {  
    var ano = anos3[i_ano];   
    img_out = img_out.addBands(mask3(valor,ano, imagem));
  }
  
  img_out = img_out.addBands(imagem.select('classification_2025'));
  
  return img_out;
};





var filtered = imageAllBands;

var mask3first = function(valor, imagem){
  var mask = imagem.select('classification_1985').neq (valor)
        .and(imagem.select('classification_1986').eq(valor))
        .and(imagem.select('classification_1987').eq (valor));
        
  var muda_img = imagem.select('classification_1985').mask(mask.eq(1)).where(mask.eq(1), valor);
  
  var img_out = imagem.select('classification_1985').blend(muda_img);
  
  img_out = img_out.addBands([
    imagem.select('classification_1986'),
    imagem.select('classification_1987'),
    imagem.select('classification_1988'),
    imagem.select('classification_1989'),
    imagem.select('classification_1990'),
    imagem.select('classification_1991'),
    imagem.select('classification_1992'),
    imagem.select('classification_1993'),
    imagem.select('classification_1994'),
    imagem.select('classification_1995'),
    imagem.select('classification_1996'),
    imagem.select('classification_1997'),
    imagem.select('classification_1998'),
    imagem.select('classification_1999'),
    imagem.select('classification_2000'),
    imagem.select('classification_2001'),
    imagem.select('classification_2002'),
    imagem.select('classification_2003'),
    imagem.select('classification_2004'),
    imagem.select('classification_2005'),
    imagem.select('classification_2006'),
    imagem.select('classification_2007'),
    imagem.select('classification_2008'),
    imagem.select('classification_2009'),
    imagem.select('classification_2010'),
    imagem.select('classification_2011'),
    imagem.select('classification_2012'),
    imagem.select('classification_2013'),
    imagem.select('classification_2014'),
    imagem.select('classification_2015'),
    imagem.select('classification_2016'),
    imagem.select('classification_2017'),
    imagem.select('classification_2018'),
    imagem.select('classification_2019'),
    imagem.select('classification_2020'),
    imagem.select('classification_2021'),
    imagem.select('classification_2022'),
    imagem.select('classification_2023'),
    imagem.select('classification_2024'),
    imagem.select('classification_2025')
  ]);
  
  return img_out;
};

var mask3last = function(valor, imagem){
  var mask = imagem.select('classification_2022').eq (valor)
        .and(imagem.select('classification_2023').eq(valor))
        .and(imagem.select('classification_2024').neq (valor));
        
  var muda_img = imagem.select('classification_2025').mask(mask.eq(1)).where(mask.eq(1), valor);

  var img_out = imagem.select('classification_1985');

  img_out = img_out.addBands([
    imagem.select('classification_1986'),
    imagem.select('classification_1987'),
    imagem.select('classification_1988'),
    imagem.select('classification_1989'),
    imagem.select('classification_1990'),
    imagem.select('classification_1991'),
    imagem.select('classification_1992'),
    imagem.select('classification_1993'),
    imagem.select('classification_1994'),
    imagem.select('classification_1995'),
    imagem.select('classification_1996'),
    imagem.select('classification_1997'),
    imagem.select('classification_1998'),
    imagem.select('classification_1999'),
    imagem.select('classification_2000'),
    imagem.select('classification_2001'),
    imagem.select('classification_2002'),
    imagem.select('classification_2003'),
    imagem.select('classification_2004'),
    imagem.select('classification_2005'),
    imagem.select('classification_2006'),
    imagem.select('classification_2007'),
    imagem.select('classification_2008'),
    imagem.select('classification_2009'),
    imagem.select('classification_2010'),
    imagem.select('classification_2011'),
    imagem.select('classification_2012'),
    imagem.select('classification_2013'),
    imagem.select('classification_2014'),
    imagem.select('classification_2015'),
    imagem.select('classification_2016'),
    imagem.select('classification_2017'),
    imagem.select('classification_2018'),
    imagem.select('classification_2019'),
    imagem.select('classification_2020'),
    imagem.select('classification_2021'),
    imagem.select('classification_2022'),
    imagem.select('classification_2023'),
    imagem.select('classification_2024')
  ]);
  
  img_out = img_out
    .addBands(imagem.select('classification_2025').blend(muda_img));
  
  return img_out;
};




// implementation
var filtered, original;
if(inputVersion === 1) {
  filtered = classification;
  original = classification;
}
else {
  filtered = classification;
  original = classification;
}


for (var i_class=0;i_class<first.length; i_class++){  
   var id_class = first[i_class]; 
   filtered = mask3first(id_class, filtered);
}

for (var i_class=0;i_class<last.length; i_class++){  
   var id_class = last[i_class]; 
   filtered = mask3last(id_class, filtered);
}

for (var i_class=0;i_class<middle.length; i_class++){  
   var id_class = middle[i_class]; 
   filtered = window4years(filtered, id_class);
   filtered = window5years(filtered, id_class);
}

for (var i_class=0;i_class<middle.length; i_class++){  
   var id_class = middle[i_class]; 
   filtered = window3years(filtered, id_class);
}


for (var i_class=0;i_class<middle.length; i_class++){  
   var id_class = middle[i_class]; 
   filtered = window3years(filtered, id_class)
}





if(optionalFilters.fourYear && optionalFilters.fiveYears) {
  for (var i = 0; i < middle.length; i++){  
     var id_class = middle[i];
     filtered = window4years(filtered, id_class);
     filtered = window5years(filtered, id_class);
  }
}

if(optionalFilters.fourYear) {
  for (var i = 0; i < middle.length; i++){
     var id_class = middle[i];
     filtered = window4years(filtered, id_class);
  }
}

if(optionalFilters.fiveYear) {
  for (var i = 0; i < middle.length; i++){
     var id_class = middle[i];
     filtered = window5years(filtered, id_class);
  }
}

/**
 * Visualizations
 */
Map.setOptions('SATELLITE');
var palette1= require('users/mapbiomas/modules:Palettes.js').get('classification6');
var referenceVis = { min: 0, max: 50, palette: palette};
var vis = {
  'bands': ['classification_' + year],
  'min': 0,
  'max': 50,
  'palette': palette,
  'format': 'png'
};
print(mosaic.size().getInfo())
if(mosaic.size().getInfo() !== 0) {
  Map.addLayer(
    mosaic
      .mosaic()
      .updateMask(regionsRaster), 
      {
        'bands': ['swir1_median', 'nir_median', 'red_median'],
        'gain': [0.08, 0.06, 0.08],
        'gamma': 0.65
      },
    'Mosaico ' + year, false
  );
}

Map.addLayer(
  original,
  vis,
  'Clas Original ' + year,
  false
);

Map.addLayer(
  filtered,
  vis,
  'Clas Filtrada ' + year,
  false
);

Map.addLayer(
  regionsLayer.style({
      "color": "ffffff",
      "fillColor": "ff000000"
  }),
  {},
  'Region'
);


/**
 * Export images to asset
 */
var outputAsset = 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA/clasificacion-ft/';
var imageName = 'AGRICULTURA-'+fullRegion + '-' + outputVersion;

filtered = filtered.select(bandNames)
  .set({
    code_region: regionId,
    pais: country,
    version: outputVersion,
    descripcion: 'filtro temporal',
    cover: cover
  });
  
  
// Visualización en el mapa:
// - Capa general de ocurrencias de la clase (valores 0 a 40)
Map.addLayer(acumulado_agri, { min: 0, max: 40 }, 'Acumulado clase ' + 18,false);
// - Capa de áreas donde la clase solo aparece 2 años
Map.addLayer(anio2_agri, { palette: 'red' }, 'Solo 2 años - clase ' + 18,false);
// - Capa de áreas donde la clase solo aparece 1 año
Map.addLayer(anio1_agri, { palette: 'purple' }, 'Solo 1 año - clase ' + 18,false);



print('INPUT: ' + fullRegion + '-' + inputVersion, classification);
print('OUTPUT: ' + imageName, filtered);

Export.image.toAsset({
  image: filtered,
  description: imageName,
  assetId:  outputAsset + imageName,
  pyramidingPolicy: { '.default': 'mode' },
  region: regionsLayer.geometry().bounds(),
  scale: 30,
  maxPixels: 1e13
});


var Titulo = ui.Label('Agricultura - ID 18 - Filtro Temporal - Región '+regionId, {
     stretch: 'horizontal',
    textAlign: 'center',
    fontWeight: 'bold',
    color:'#F15EE6',
    position:'bottom-left',
    backgroundColor: 'black',
    fontSize: '10 px'});
    
Map.add(Titulo);
Map.setOptions('HYBRID');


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