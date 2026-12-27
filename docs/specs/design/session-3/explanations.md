# What the "i" says

One text for each kind of drawing. It explains the drawing, never the user's metric. The first words of each sentence
are in bold. Correct a sentence only if the drawing it describes ended up different.

The app says only the sentences that are true of the drawing on screen: nothing of a goal's line where the metric has none, or
of a gap in a line that keeps the last value. `web/src/stats/explain.ts` chooses them, and a test holds the app's words to this
page's.

## Simple

| Drawing | Español | English |
| --- | --- | --- |
| **A line, by day** · Una línea / A line | **La línea gruesa** es la media de los últimos 7 días. Dice si vas subiendo o bajando. | **The thick line** is the average of the last 7 days. It says whether you are going up or down. |
| | **La sombra** es cada día por separado. | **The shade** is each day on its own. |
| | **Un hueco** es un día sin anotar. | **A gap** is a day with nothing logged. |
| **A line, by day, with fewer than ten days**, in place of the first two | **La línea** une el valor de cada día. | **The line** joins the value of each day. |
| **A line, by week or month** · Una línea / A line | **La línea** es la media de cada semana o de cada mes. | **The line** is the average of each week or month. |
| | **La franja** va del día más bajo al más alto. | **The band** goes from the lowest day to the highest. |
| | **Un hueco** es un tiempo sin anotar. | **A gap** is a time with nothing logged. |
| **A line with a "stay between" goal**, one more sentence | **La zona suave** va de tu mínimo a tu máximo. Dentro, vas bien. | **The soft area** goes from your lowest to your highest. Inside it, you are fine. |
| **Capsules** · Cápsulas / Capsules | **Cada cápsula** es un día, una semana o un mes. | **Each capsule** is a day, a week or a month. |
| | **Cuanto más alta,** más cantidad. El color se hace más fuerte al llegar a tu objetivo o pasar tu límite. | **The taller it is,** the larger the amount. The colour gets stronger when you reach your goal or pass your limit. |
| | **La línea de puntos** es tu objetivo o tu límite. | **The dotted line** is your goal or your limit. |
| **Capsules, by year**, in place of the first sentence | **Cada cápsula** es un año. | **Each capsule** is a year. |
| **Capsules with "none at all"** · Cápsulas / Capsules | **Cada cápsula** es un tiempo en que pasó. | **Each capsule** is a time it happened. |
| | **Cuanto más alta,** más cantidad. | **The taller it is,** the larger the amount. |
| | **Un punto en el suelo** es un tiempo sin nada. | **A dot on the floor** is a time with none. |
| **So far** · Lo que llevas / So far | **La línea** suma todo desde el primer día. | **The line** adds up everything since the first day. |
| | **Los puntos** son lo que pide todo el mes o el año. | **The dots** are what the whole month or year asks for. |
| **So far, over two dates**, in place of the second sentence | **Los puntos** son lo que piden todos esos días. | **The dots** are what all those days ask for. |
| | **Donde se cruzan** llegaste al objetivo o pasaste el límite. | **Where they cross** you reached the goal or passed the limit. |
| **Dots** · Puntos / Dots | **Un punto grande** es un día que sí. | **A large dot** is a day with a yes. |
| | **Un punto chico** es un día que no. | **A small dot** is a day with a no. |
| | **Sin punto** es un día sin anotar. | **No dot** is a day with nothing logged. |
| **Yes or no, or levels, with "none at all"** · Días sin / Days without | **Un círculo vacío** es un día sin. | **An empty circle** is a day without it. |
| | **Uno con color** es un día en que pasó. | **One with colour** is a day it happened. |
| | **La banda** une los días seguidos sin. | **The band** joins the days in a row without it. |
| **Levels, a glass a day** · Cuánto, en niveles / How much, in levels | **Vacío** es el primer nivel y lleno es el último. | **Empty** is the first level and full is the last. |
| | **Sin círculo** es un día sin anotar. | **No circle** is a day with nothing logged. |
| **Levels, columns** · Días de cada nivel / Days of each level | **Cada columna** es una semana o un mes. | **Each column** is a week or a month. |
| **The same, by year**, in place of the first sentence | **Cada columna** es un año. | **Each column** is a year. |
| | **Más alta** es más días. | **Taller** is more days. |
| | **Cada tono** es un nivel. El más fuerte es el último. | **Each tone** is a level. The strongest is the last one. |
| **The same, where the first level is something that happened**, one more sentence | **Una pieza vacía** es el primer nivel. | **An empty part** is the first level. |
| **Months with a goal** · Meses con objetivo / Months with a goal | **El color y el signo** dicen si llegaste. | **The colour and the sign** say whether you made it. |
| | **El número** es tu media, o las veces que lo hiciste de las que tocaban. | **The number** is your average, or how many times you did it out of the times asked. |
| | **Con rayas** faltan varios días por anotar. | **With stripes,** several days have nothing logged. |
| **Months without a goal** · Meses sin objetivo / Months without a goal | **Se llena como agua:** vacío es poco y lleno es mucho. | **It fills like water:** empty is a little and full is a lot. |
| | **La ola** son los días reales de ese mes. | **The wave** is the real days of that month. |
| | **No juzga:** lleno no es mejor ni peor. | **It doesn't judge:** full is neither better nor worse. |
| **By weekday** · Por día de la semana / By weekday | **Cada columna** es un día de la semana. | **Each column** is a weekday. |
| | **La línea de puntos** es tu media en cualquier día. | **The dotted line** is your average on any day. |
| | **«Un hábito claro»** pasa demasiadas veces para ser casualidad. | **"A clear habit"** happens too often to be chance. |
| **The grid of all pairs** · Todas las parejas / All pairs | **Cada cuadro** es una pareja de métricas. | **Each square** is a pair of metrics. |
| | **Cuanto más fuerte es el color,** más clara es la relación. | **The stronger the colour,** the clearer the link. |
| | **Un color** es que van a la par y el otro, al contrario. | **One colour** means they move together, and the other, in opposite ways. |

## Longer, for two metrics

| Drawing | Español | English |
| --- | --- | --- |
| **Over time** · Dos métricas en el tiempo / Two metrics over time | **¿10 es igual que 4 cafés?** No. Están a la misma altura porque cada línea tiene su propia regla. | **Is 10 the same as 4 coffees?** No. They sit at the same height because each line has its own scale. |
| | **La regla de la izquierda** es del ánimo, de 0 a 10. La de la derecha es de los cafés, de 0 a 4. | **The scale on the left** is for mood, from 0 to 10. The one on the right is for coffees, from 0 to 4. |
| | **No mires cuál está más alta.** Mira si se mueven a la vez. | **Don't look at which one is higher.** Look at whether they move at the same time. |
| | **Suben juntas:** van a la par. Una sube y la otra baja: van al contrario, como aquí. | **Both go up:** they move together. One goes up and the other down: they move in opposite ways, as here. |
| **Each day** · Un punto por día / One dot per day | **Cada punto es un día.** El marcado tuvo 3 cafés y un 5 de ánimo. | **Each dot is a day.** The marked one had 3 coffees and a mood of 5. |
| | **Más a la derecha,** más cafés. Más arriba, mejor ánimo. | **Further right,** more coffees. Higher up, a better mood. |
| | **La línea es la tendencia.** Aquí baja: los días con más café suelen tener peor ánimo. | **The line is the trend.** Here it goes down: days with more coffee tend to have a worse mood. |
| | **Puntos cerca de la línea:** relación fuerte. Puntos por todas partes: casi ninguna. | **Dots close to the line:** a strong link. Dots all over the place: almost none. |
| **Each day, where one of them is a yes or no or levels**, in place of the last two | **Más puntos juntos** son más días así. | **More dots together** are more days like that. |
| **The same, where the second one is a number**, one more sentence | **La raya corta** es la media de cada grupo. | **The short line** is the average of each group. |
| **Average** · Media por grupos / Average by group | **Tus días se parten en grupos,** de menos a más cafés. | **Your days are split into groups,** from fewer to more coffees. |
| | **Cada punto** es la media de ánimo de ese grupo. | **Each dot** is the average mood of that group. |
| | **La franja** tiene la mitad de los días. Si es ancha, varían mucho. | **The band** holds half of the days. If it is wide, they vary a lot. |
| **Groups side by side** · Grupos, uno al lado del otro / Groups side by side | **Cada grupo** junta los días con la misma respuesta. | **Each group** holds the days with the same answer. |
| | **Compara su altura:** si es parecida, casi no hay relación. | **Compare their height:** if it is similar, there is almost no link. |
| **A button in the four above:** · ¿Cómo se comparan si se miden distinto? / How are they compared if they are measured differently? | **La app no compara cafés con puntos.** Mira si cada día estás por encima o por debajo de lo normal en ti, y cuánto. | **The app doesn't compare coffees with points.** It looks at whether each day is above or below your usual, and by how much. |
| | **Aquí, 4 de 5 días** van al contrario: con más café, menos ánimo. | **Here, 4 days out of 5** go in opposite ways: more coffee, lower mood. |
| | **Los niveles** cuentan por su orden: nada, poco, medio, mucho. | **Levels** count by their order: none, low, medium, high. |
| | **Que vayan juntas** no prueba que una cause la otra. | **Moving together** doesn't prove that one causes the other. |
