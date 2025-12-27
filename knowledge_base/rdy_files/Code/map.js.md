# map.js.txt

---

```text
function pointpos(x0, y0, x1, y1, x, y)
{
	var ax = x1 - x0;
	var ay = y1 - y0;
	var bx = x - x0;
	var by = y - y0;
	return ax * by > bx * ay;
}

class Map	// ����� ��� �������� ������� �����
{
	constructor(length, width, a) // ����������� - �����, ���������� ��� �������� �������
	{
		var b = a * Math.sqrt(3);

		if (typeof(length) != "number" || typeof(width) != "number" || length <= 0 || width <= 1)
			throw new RangeError("Wrong gabarite");
		
		this.cells = new Array(length);	// ���� ��� �������� ����� ������� �����
		this.a = a;	// ������ � Map �������� a, ���������� ��� ��������� ��������
		this.gamer_row = 0;
		this.gamer_col = 0;
		this.selected_row = -1;
		this.selected_col = -1;
		this.selection_confirm = false;
		this.target_row = -1;
		this.target_col = -1;
		this.step_count = 1; // ��������� ������ ���� � �������
		this.shot_radius = 7; // ��������� ������ �������� � �������

		for (var j = 0; j < length; j++)	// ������ ������ �����
		{
			if (j % 2 == 0)			// ��������� ������ �� ������-��������
				this.cells[j] = new Array(width);	// ���
			else
				this.cells[j] = new Array(width - 1); 	// �����

			for (var i = 0; i < this.cells[j].length; i++) // ������ ������
			{
				var xc = i * b + (j % 2) * b / 2 + b / 2;
				var yc = 1.5 * a * j + a;
				this.cells[j][i] = new Cell(xc, yc);
			}
		}
	}

	get length()	// �������� - ����� �������� ����
	{
		return this.cells.length;
	}
	
	get width()	// ������ �������� ����
	{
		return this.cells[0].length;
	}

	setselectable() // ������ ������� ����
	{
		var gamer_cell = this.cells[this.gamer_row][this.gamer_col];
		var b = this.a * Math.sqrt(3) * this.step_count * 1.1; // �������� �� ����������� ������������ ����������
		
		for (var j = 0; j < this.cells.length; j++) 
		{
			for (var i = 0; i < this.cells[j].length; i++)
			{
				var cur_cell = this.cells[j][i];
				var dx = cur_cell.x - gamer_cell.x;
				var dy = cur_cell.y - gamer_cell.y;
				cur_cell.selectable = Math.sqrt(dx * dx + dy * dy) <= b;

			}
		}		
	}

	setvulnerable() // ������ ������� ��������
	{
		var selected_cell = this.cells[this.selected_row][this.selected_col];
		var b = this.a * Math.sqrt(3) * this.shot_radius + 0.1; // �������� �� ����������� ������������ ����������

		var x = new Array(6);
		var y = new Array(6);
		
		x[0] = selected_cell.x - b;
		y[0] = selected_cell.y;
		x[1] = selected_cell.x - b / 2;
		y[1] = selected_cell.y - b / 2 * Math.sqrt(3);
		x[2] = selected_cell.x + b / 2;
		y[2] = selected_cell.y - b / 2 * Math.sqrt(3);
		x[3] = selected_cell.x + b;
		y[3] = selected_cell.y;
		x[4] = selected_cell.x + b / 2;
		y[4] = selected_cell.y + b / 2 * Math.sqrt(3);
		x[5] = selected_cell.x - b / 2;
		y[5] = selected_cell.y + b / 2 * Math.sqrt(3);


		for (var j = 0; j < this.cells.length; j++)
		{
			for (var i = 0; i < this.cells[j].length; i++)
			{

				var cur_cell = this.cells[j][i];
				var vulnerable = true;

				if (!pointpos(x[5], y[5], x[0], y[0], cur_cell.x, cur_cell.y))
					vulnerable = false;
				else
				{
					for (var k = 1; k < 6; k++)
					{
						if (!pointpos(x[k - 1], y[k - 1], x[k], y[k], cur_cell.x, cur_cell.y))
						{
							vulnerable = false;
							break;
						}
					}
				}

				cur_cell.vulnerable = vulnerable;
			}
		}
	}
	
	clearvulnerable()
	{
		for (var j = 0; j < this.cells.length; j++)
		{
			for (var i = 0; i < this.cells[j].length; i++)
				this.cells[j][i].vulnerable = false;
		}
	}
}

class Cell	// ����� ��� �������� ��������� ������
{
	constructor(x,  y)
	{
		this.x = x;	// ���������� ������
		this.y = y;
		//this.selected = false;
		this.selectable = false;
		this.vulnerable = false; // ���� �������� ��� ��������
		this.gamer = 0;//Object.freeze({"empty":0, "me":1, "friend":2, "foe":3, "bonus":4})	// ��� ����� �� ������
		this.selectedbyfriend = false;	// ������ ����� �������� / ���� ������
		this.shield = false;
		this.exploded = false; // �����
	}
}

function drawmap(map, canvas, images)	// ������� ��������� �����
{
	var x = new Array(6);
	var y = new Array(6);
	var b = map.a * Math.sqrt(3);
  
  if (canvas.getContext)
  {
	var ctx = canvas.getContext("2d");
	ctx.clearRect(0, 0, canvas.width, canvas.height);
	ctx.strokeStyle = "#000000";

	for (var j = 0; j < map.length; j++)
	{
		for (var i = 0; i < map.cells[j].length; i++)
		{
			var x0 = i * b + (j % 2) * b / 2;
			var y0 = 1.5 * map.a * j;

			x[0] = x0 + b / 2;
			y[0] = y0;

			x[1] = x0 + b;
			y[1] = y0 + map.a / 2;

			x[2] = x0 + b;
			y[2] = y0 + 1.5 * map.a;

			x[3] = x0 + b / 2;
			y[3] = y0 + 2 * map.a;

			x[4] = x0;
			y[4] = y0 + 1.5 * map.a;

			x[5] = x0;
			y[5] = y0 + map.a / 2;

			var cur_cell = map.cells[j][i]; // ��������� �������������� ������ � ����������, ����� �� ���������

			if (j == map.gamer_row && i == map.gamer_col)
				ctx.fillStyle = "#55cf30"; //"#9944ff";
			else if (j == map.selected_row && i == map.selected_col)
				ctx.fillStyle = "#55cf30";
			else if (cur_cell.selectable)
				ctx.fillStyle = "#ffff00";
			else if (cur_cell.vulnerable)
				ctx.fillStyle = "#ffa0a0";
			else
				ctx.fillStyle = "#ffffff";

			ctx.beginPath(); // ���������� ��������������
			ctx.moveTo(x[0], y[0]);

			for (var k = 1; k < 6; k++)
			{
				ctx.lineTo(x[k], y[k]);
			}

			ctx.closePath();		
			ctx.stroke(); // ��������� ��������������

			if (ctx.fillStyle != "#ffffff")
				ctx.fill();

			if (j == map.gamer_row && i == map.gamer_col)
				ctx.drawImage(images[0], x0 - map.a, y0 + map.a * 0.3, map.a * 4, map.a * 1.5);
			else if (j == map.target_row && i == map.target_col)
				ctx.drawImage(images[1], x0 - m.a * 0.12, y0, map.a * 2, map.a * 2);
			
 		}
	}
	if (map.selected_row >= 0 && map.selected_col >= 0 && map.target_col >= 0 && map.target_row >= 0)
	{
		//alert("A");
		ctx.strokeStyle = "#ff0000";
		ctx.beginPath();
		ctx.moveTo(map.cells[map.selected_row][map.selected_col].x, map.cells[map.selected_row][map.selected_col].y);
		ctx.lineTo(map.cells[map.target_row][map.target_col].x, map.cells[map.target_row][map.target_col].y);
		ctx.stroke();
	}
   }
}

// ������� ��������� ��������� � � � ���������� col row
// ���������:
// x, y - ���������� ������������ ������ ���� ������
// a - ������ 1 �� 6 ����� ������ � ��������
// m - ��������� ������ �������� ����

function recalcCoords(x, y, m)
{
	var ret = { };
	var r = m.a / 2 * Math.sqrt(3);
	var j = Math.floor(y / 1.5 / m.a);// ���������� � ������� ������

	if (j % 2 != 0)
		x -= r;

	var i = Math.floor(x / Math.sqrt(3) / m.a);

	if (j % 2 != 0)
		x += r;
	
	if (j < 0 || j >= m.cells.length || i < 0 || i >= m.cells[j].length)
	{
		ret.row = -1;
		ret.col = -1;
		return ret;
	}

	var dist = Math.sqrt((x - m.cells[j][i].x) * (x - m.cells[j][i].x) + (y - m.cells[j][i].y) * (y - m.cells[j][i].y));

	if (dist > r)
	{
		if (j == 0)
		{
			ret.row = -1;
			ret.col = -1;
			return ret;
		}
		else
		{
			j--;
			dist = Math.sqrt((x - m.cells[j][i].x) * (x - m.cells[j][i].x) + (y - m.cells[j][i].y) * (y - m.cells[j][i].y));
			var i2 = j % 2 == 0 ? i + 1 : i - 1;

			
			if  (i2 >= 0 && i2 < m.width && Math.sqrt((x - m.cells[j][i2].x) * (x - m.cells[j][i2].x) + (y - m.cells[j][i2].y) * (y - m.cells[j][i2].y)) < dist)
				i = i2;
		}
	}

	ret.row = j;
	ret.col = i;
	return ret;
}

// ���������� ����� ������ �� �������� ����
// ���������:
// x, y - ���������� ������������ ������ ���� ������
// a - ������ ������ � ��������
// m - ��������� ������ �������� ����
// canvas - ������� ����������, �� ������� �� ������ ������� ����

function handleCellClick(x, y, m, canvas, images)
{
	var pos = recalcCoords(x, y, m);

	// =================================================================
	if (pos.col >= 0)
	{
		if (pos.col == m.selected_col && pos.row == m.selected_row)
		{
			m.selection_confirm = true;
		}
		else if (m.selection_confirm)
		{
			if (m.cells[pos.row][pos.col].vulnerable)
			{
				m.target_row = pos.row;
				m.target_col = pos.col;
			}
			else
			{
				m.selection_confirm = false;
				m.target_row = -1;
				m.target_col = -1;
				m.selected_row = m.gamer_row;
				m.selected_col = m.gamer_col;
				m.clearvulnerable();
			}
		}
		else if (m.cells[pos.row][pos.col].selectable)
		{
			m.selected_row = pos.row;
			m.selected_col = pos.col;
			m.target_row  = -1;
			m.target_col = -1;
			m.selection_confirm = false;
			m.setvulnerable();
		}
	}
	else
	{
		m.selection_confirm = false;
		m.target_row = -1;
		m.target_col = -1;
		m.selected_row = m.gamer_row;
		m.selected_col = m.gamer_col;
	}

	drawmap(m, canvas, images);
}

```