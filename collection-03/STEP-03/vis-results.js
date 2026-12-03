/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 3 - CROSS-CUTTING: AGRICULTURE
 * STEP 03: CLASSIFICATION RESULTS VISUALIZATION
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Builds a multi-panel UI grid to visually validate the agriculture
 *                classification (Class 18) across the time series, next to the
 *                annual mosaics.
 * @inputs        - Classification ImageCollection (clasificacion/)
 *                - Region vector (Regiones_agri_2024_c6)
 *                - Mosaic ImageCollections (mosaics_col)
 * @outputs       - Earth Engine UI: multi-panel interactive map grid
 * ==============================================================================
 */

/* ============================================================================
  1. PARÁMETROS DE CONFIGURACIÓN
============================================================================ */
var param = {
  regionId: 30220,
  country: 'COLOMBIA',
  numColumns: 4,
  classId: 18,
  inputVersion: '1',
};

var years = [
  1985, 1986, 1987, 1988, 1989, 1990,
  1991, 1992, 1993, 1994, 1995, 1996,
  1997, 1998, 1999, 2000, 2001, 2002,
  2003, 2004, 2005, 2006, 2007, 2008,
  2009, 2010, 2011, 2012, 2013, 2014,
  2015, 2016, 2017, 2018, 2019, 2020,
  2021, 2022, 2023, 2024, 2025
];

/* ============================================================================
  2. IMPORTACIÓN DE MÓDULOS Y RUTAS
============================================================================ */
var paths = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-3/modules/CollectionDirectories.js').paths;
var palette = require('users/raisgmb01/projects-mapbiomas:mapbiomas-colombia/collection-5/modules/Palettes.js').get('ColombiaCol1');

var basePath = 'projects/mapbiomas-colombia/assets/LULC/COLECCION3/TRANSVERSALES/AGRICULTURA';
var regionsAsset = 'projects/mapbiomas-colombia/assets/DATOS_AUXILIARES/VECTORES/AGRICULTURA/Regiones_agri_2024_c6';

/* ============================================================================
  3. REGIÓN Y CLASIFICACIÓN
============================================================================ */
var regionsLayer = ee.FeatureCollection(regionsAsset)
  .filterMetadata('id_regionc', 'equals', param.regionId);
var vector = regionsLayer.geometry();

var classification = ee.ImageCollection(basePath + '/clasificacion')
  .filterMetadata('region', 'equals', param.regionId)
  .filterMetadata('version', 'equals', param.inputVersion)
  .mosaic()
  .eq(param.classId).selfMask().multiply(param.classId);

/* ============================================================================
  4. CARGA DE MOSAICOS DE REFERENCIA
============================================================================ */
var mosaicCollections = paths.mosaics_col.map(function (path) {
  return ee.ImageCollection(path);
});
var mosaics = mosaicCollections[0]
  .merge(mosaicCollections[1])
  .merge(mosaicCollections[2])
  .merge(mosaicCollections[3])
  .filter(ee.Filter.eq('country', param.country))
  .filterBounds(vector);

var regionMosaics = ee.FeatureCollection(paths.regiones_mosaicos);
mosaics = mosaics.map(function (img) {
  return img
    .clip(regionMosaics.filter(ee.Filter.eq('id_region', img.get('region_code'))))
    .clip(vector);
});

/* ============================================================================
  5. CONSTRUCCIÓN DE MAPAS MULTITEMPORALES ENLAZADOS
============================================================================ */
var maps = [];

years.forEach(function (year) {
  var mosaic = mosaics.filter(ee.Filter.eq('year', year));
  var map = ui.Map();

  map.add(ui.Label(year, {
    position: 'bottom-left',
    fontWeight: 'bold'
  }));

  map.addLayer(mosaic, { bands: ['swir1_median', 'nir_median', 'red_median'],   gain: [0.08, 0.06, 0.2] }, 'Mosaic Green ' + year, false);
  map.addLayer(mosaic, { bands: ['nir_median', 'swir1_median', 'red_median'],   gain: [0.06, 0.08, 0.2] }, 'Mosaic Red ' + year, true);
  map.addLayer(mosaic, { bands: ['swir2_median', 'swir1_median', 'red_median'], gain: [0.1, 0.06, 0.1]  }, 'Mosaic Beta ' + year, false);

  map.addLayer(
    classification,
    {
      bands: 'classification_' + year,
      min: 0,
      max: palette.length - 1,
      palette: palette
    },
    'Clasificación ' + year,
    true
  );

  map.drawingTools().setLinked(true);
  maps.push(map);
});

// Sincronizar movimientos de cámara entre mapas
var linker = ui.Map.Linker(maps);

/* ============================================================================
  6. DISEÑO DE INTERFAZ Y VISUALIZACIÓN
============================================================================ */
var title = ui.Label(
  'Clasificación multitemporal - Agricultura - Región: ' + param.regionId,
  {
    stretch: 'horizontal',
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: '20px',
    padding: '10px'
  }
);

var rows = [];
for (var i = 0; i < maps.length; i += param.numColumns) {
  rows.push(
    ui.Panel(
      maps.slice(i, i + param.numColumns),
      ui.Panel.Layout.Flow('horizontal'),
      { stretch: 'both' }
    )
  );
}

var mapGrid = ui.Panel(
  rows,
  ui.Panel.Layout.Flow('vertical'),
  { stretch: 'both' }
);

ui.root.widgets().reset([title, mapGrid]);
ui.root.setLayout(ui.Panel.Layout.Flow('vertical'));

maps[0].centerObject(vector, 8);
