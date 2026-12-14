from app import classify
from app.zones import aggregate_zones, classify_shot


def test_zone_classification():
    assert classify_shot(0, 0, 2, is_dunk=True) == "restricted_area"
    assert classify_shot(800, 300, 2) == "restricted_area"
    assert classify_shot(2600, 1000, 2) == "paint"
    assert classify_shot(0, 3200, 2) == "mid_range_right"
    assert classify_shot(0, -3200, 2) == "mid_range_left"
    assert classify_shot(4500, 300, 2) == "mid_range_center"
    assert classify_shot(10, 7000, 3) == "corner_three_right"
    assert classify_shot(10, -7000, 3) == "corner_three_left"
    assert classify_shot(5212, 4555, 3) == "wing_three_right"
    assert classify_shot(4000, -5500, 3) == "wing_three_left"
    assert classify_shot(7500, 200, 3) == "top_three"


def test_aggregate_zones_percentages():
    shots = [{"zone": "paint", "made": 1}, {"zone": "paint", "made": 0}, {"zone": "top_three", "made": 0}]
    z = {r["zone"]: r for r in aggregate_zones(shots)}
    assert z["paint"] == {"zone": "paint", "attempts": 2, "made": 1, "pct": 50.0}
    assert z["top_three"]["pct"] == 0.0 and z["restricted_area"]["pct"] is None
    assert len(z) == 10


def test_classification_keywords_multilingual():
    cat = lambda s: classify.classify(s)[0]  # noqa: E731
    assert cat("Llull se lesiona y será baja tres semanas") == "injury"
    assert cat("El Unicaja ficha a un pívot") == "transfer"
    assert cat("Kids&Us Manresa renueva a su base") == "transfer"
    assert cat("Joventut: lesionat el seu base") == "injury"
    assert cat("Team signs veteran guard") == "transfer"
    assert cat("Star ruled out with injury") == "injury"
    assert cat("Resumen de la jornada 13") == "general"
    assert cat("Se lesiona y firma su renovación") == "injury"  # injury wins when both match
    assert classify.classify("Llull vuelve tras su lesión")[1] is True  # recovery flag


def test_team_matching_uses_aliases_and_ignores_ambiguous_words():
    teams = [{"id": 1, "club_id": 9, "name": "Real Madrid", "short_name": "Real Madrid"},
             {"id": 2, "club_id": 3, "name": "Kosner Baskonia", "short_name": "Kosner Basko"},
             {"id": 3, "club_id": 658, "name": "iLERNA Lleida", "short_name": "iLERNA Lleida"}]
    assert classify.match_teams("El Real Madrid gana en Vitoria", teams) == [1]
    assert classify.match_teams("Baskonia - Lleida, hoy", teams) == [2, 3]
    assert classify.match_teams("Se juega en Madrid", teams) == []  # 'madrid' alone is ambiguous


def test_player_matching_full_name_and_unique_surname():
    players = [{"id": 1, "name": "Facu Campazzo", "first_name": "Facundo", "last_name": "Campazzo"},
               {"id": 2, "name": "Sergio Llull", "first_name": "Sergio", "last_name": "Llull"},
               {"id": 3, "name": "Juan Perez", "first_name": "Juan", "last_name": "Perez"},
               {"id": 4, "name": "Pedro Perez", "first_name": "Pedro", "last_name": "Perez"},
               {"id": 5, "name": "Ricky Sada", "first_name": "Ricky", "last_name": "Sada"}]
    assert classify.match_player("Facu Campazzo, baja dos semanas", players) == 1
    assert classify.match_player("Campazzo se lesiona", players) == 1      # unique surname >= 5 letters
    assert classify.match_player("Sada se lesiona", players) is None       # 4 letters: too ambiguous
    assert classify.match_player("Perez se lesiona", players) is None      # shared surname


def test_departure_headlines():
    title = "Mac McClung y FIATC Girona separan sus caminos"
    assert classify.classify(title)[0] == "transfer" and classify.is_departure(title)
    assert classify.is_departure("El Baskonia y su escolta acuerdan la rescisión del contrato")
    assert classify.is_departure("Team parts ways with veteran guard")
    assert classify.is_departure("Mac McClung abandona Girona")
    assert not classify.is_departure("Tavares abandona el partido con molestias")
    assert not classify.is_departure("Punter sale del banquillo para anotar 20 puntos")
    assert not classify.is_departure("El Unicaja ficha a un pívot")
    assert not classify.is_departure("El Real Madrid parts ways with coach")  # a coach change, not a player


def test_a_headline_that_also_announces_an_arrival_is_not_a_departure():
    assert classify.is_departure("Mac McClung y FIATC Girona separan sus caminos")
    assert not classify.is_departure("Alex rescinde con el Madrid y ficha por el Bilbao")
    assert not classify.is_departure("El base abandona el Madrid y llega a Bilbao")
