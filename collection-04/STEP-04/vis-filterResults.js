/**
 * ==============================================================================
 * MAPBIOMAS COLOMBIA - COLLECTION 4 - CROSS-CUTTING: AGRICULTURE
 * STEP 04: FILTER RESULTS VISUALIZATION
 * ==============================================================================
 * @version       1.0
 * @update        December 2026
 * @attribution   MapBiomas Colombia (Fundacion Gaia Amazonas)
 * @description   Builds a multi-panel UI grid to visually validate the filtered
 *                classification (paso CF) across the time series.
 * @inputs        - Filtered classification ImageCollection (agri_filtros_c1)
 *                - Region vector (agri_regiones)
 * @outputs       - Earth Engine UI: multi-panel interactive map grid
 * ==============================================================================
 */

/* ============================================================================
  1. PARÁMETROS DE CONFIGURACIÓN
============================================================================ */
var param = {
  'id_region': 30222,
  'numColumns': 4,
  'country': 'COLOMBIA',
  'transversal_id':18,
  'paso': 'CF', // CO: CLASIFICACION ORIGINAL, CF: Clasificacion con filtros
  'version_input': 44,
};

var years = [
  1985, 1986, 1987, 1988, 1989, 1990,
  1991, 1992, 1993, 1994, 1995, 1996,
  1997, 1998, 1999, 2000, 2001, 2002,
  2003, 2004, 2005, 2006, 2007, 2008,
  2009, 2010, 2011, 2012, 2013, 2014,
  2015, 2016, 2017, 2018, 2019, 2020,
  2021, 2022, 2023, 2024, 2025, 2026
];

/* ============================================================================
  2. IMPORTACIÓN DE MÓDULOS Y RUTAS
============================================================================ */
var paths_directory = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/CollectionDirectories.js').paths;
var paths_functions = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/CollectionFunctions.js');
var palette         = require('users/kahuertas/mapbiomas-colombia:mapbiomas-colombia/collection-4/modules/Palettes.js').get('colombiaCol4');

/* ============================================================================
  3. DEFINICIÓN DE RUTAS, REGIÓN Y COLECCIONES
============================================================================ */
var getMosaic               = paths_functions.getMosaic;
var getRegion               = paths_functions.getRegion;
var regions_path            = paths_directory.agri_regiones;
var integracion_agricultura = paths_directory.integracion_agricultura;
var regiones_filtros        = paths_directory.agri_filtros_c1;
var regiones_rf             = paths_directory.agri_class;
var transversal_id          = param.transversal_id
// Configuración de región y vector
var regiones = getRegion(regions_path, '', param.id_region);
var vector   = regiones.vector;



var collection_check = ''
if(param.paso == 'CO'){

  collection_check = ee.ImageCollection(regiones_rf)
                                .filter(ee.Filter.eq('region',param.id_region))
                                .mosaic()
                                .eq(transversal_id).selfMask().multiply(transversal_id)
}else{
  collection_check = ee.ImageCollection(regiones_filtros)
                                .filter(ee.Filter.eq('code_region',param.id_region))
                                .filter(ee.Filter.eq('version',param.version_input))
                                .mosaic()
                                .eq(transversal_id).selfMask().multiply(transversal_id)
}

/* ============================================================================
  4. CARGA DE MOSAICOS DE REFERENCIA
============================================================================ */
var mosaics = getMosaic(vector);

/* ============================================================================
  5. CONSTRUCCIÓN DE MAPAS MULTITEMPORALES ENLAZADOS
============================================================================ */
var maps = [];

years.forEach(function(year) {
  var mosaic2 = mosaics.filter(ee.Filter.eq('year', year));
  var map = ui.Map();

  // Etiqueta del año
  map.add(ui.Label(year, {
    position: 'bottom-left',
    fontWeight: 'bold'
  }));

  // Capas de Mosaicos (Diferentes combinaciones de bandas)
  map.addLayer(mosaic2, { bands: ['swir1_median', 'nir_median', 'red_median'],   gain: [0.08, 0.06, 0.2] }, 'Mosaic Green ' + year, false);
  map.addLayer(mosaic2, { bands: ['nir_median', 'swir1_median', 'red_median'],   gain: [0.06, 0.08, 0.2] }, 'Mosaic Red ' + year, true);
  map.addLayer(mosaic2, { bands: ['swir2_median', 'swir1_median', 'red_median'], gain: [0.1, 0.06, 0.1]  }, 'Mosaic Beta ' + year, false);
  map.addLayer(mosaic2, { bands: ['nir_median', 'swir1_median', 'red_median'],   gain: [0.05, 0.04, 0.08], 'gamma': 0.45 }, 'Mosaic Gamma ɣ ' + year, false);
  map.addLayer(mosaic2, { bands: ['swir2_median', 'nir_median', 'blue_median'],  gain: [0.05, 0.04, 0.08] }, 'Mosaic Phi φ ' + year, false);

  // Capa de Clasificación
  map.addLayer(
    collection_check,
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

// Mapa vacío para completar la grilla si es necesario
// maps.push(ui.Map());

// Sincronizar movimientos de cámara entre mapas
var linker = ui.Map.Linker(maps);

/* ============================================================================
  6. DISEÑO DE INTERFAZ Y VISUALIZACIÓN
============================================================================ */

// Título Principal
var title = ui.Label(
  'Clasificación multitemporal - MapBiomas Colombia C4 - Región: ' + param.id_region,
  {
    stretch: 'horizontal',
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: '20px',
    padding: '10px'
  }
);

// Construcción de la grilla de mapas
var numColumns = param.numColumns;
var rows = [];

for (var i = 0; i < maps.length; i += numColumns) {
  rows.push(
    ui.Panel(
      maps.slice(i, i + numColumns),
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

// Configuración de la UI Raíz
ui.root.widgets().reset([title, mapGrid]);
ui.root.setLayout(ui.Panel.Layout.Flow('vertical'));

// Centrar visualización en la región de interés
maps[0].centerObject(vector, 8);