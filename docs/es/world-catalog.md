# Catálogo del mundo y metadatos opcionales

Los metadatos proporcionan nombres y descripciones para tipos y sistemas. El catálogo del mundo permite consultar las definiciones registradas.

```ts
const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    {
        name: 'Posición',
        description: 'Coordenadas del mundo, en metros.',
    },
);

const Movement = createSystem(updateMovement, {
    name: 'Movimiento',
    description: 'Actualiza posiciones según la velocidad.',
});
```

El nombre y la descripción son opcionales. Los componentes, tags, Numeric/Multi, relaciones, eventos, recursos y estados admiten los mismos metadatos. Los objetos de sistema también pueden definir `name` y `description`. No cambian la identidad del token ni el `stableId` de persistencia.

`world.getCatalog()` devuelve instantáneas de `descriptors`, `resources`, `events`, `states` y `systems`, incluidos los alias de estado y registros posteriores. No expone tablas internas mutables ni ejecuta fábricas de componentes. El mundo conserva la propiedad de los registros.

`world.systems.getRegistrations()` devuelve ID, fase, orden, secuencia y metadatos opcionales. Cada registro tiene su propia identidad, incluso si comparte función.

`world.systems.observeExecutions(observer)` devuelve una función de cancelación. Informa de llamadas síncronas reales, sus metadatos, duración y error cuando se lanza una excepción. Los errores del observador se aíslan; se conservan los errores de la aplicación y `this`. Los sistemas con frecuencia limitada miden la llamada interior y los sistemas de eventos miden cada manejador real.

Las envolturas se instalan solo durante la observación. La última cancelación restaura las funciones originales. Sin observadores, el bucle de ejecución no cambia y no se consulta el reloj. Los observadores deben ser breves y no modificar el mundo.
