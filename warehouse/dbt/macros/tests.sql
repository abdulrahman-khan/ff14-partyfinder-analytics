{% test row_condition(model, condition) %}
SELECT * FROM {{ model }} WHERE NOT ({{ condition }})
{% endtest %}

{% test unique_grain(model, columns) %}
SELECT {{ columns | join(', ') }}, count(*) AS n
FROM {{ model }}
GROUP BY {{ columns | join(', ') }}
HAVING count(*) > 1
{% endtest %}
